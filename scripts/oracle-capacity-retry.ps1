[CmdletBinding()]
param(
    [string]$Profile = 'NEXTGEN',
    [string]$Region = 'ap-singapore-1',
    [string]$DisplayName = 'nextgen-engine',
    [int]$Ocpus = 2,
    [int]$MemoryGB = 12,
    [int]$BootVolumeGB = 80,
    [switch]$SetupOnly,
    [switch]$ShowOutput
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$env:OCI_CLI_SUPPRESS_FILE_PERMISSIONS_WARNING = 'True'

$Oci = 'C:\Program Files (x86)\Oracle\oci_cli\oci.exe'
$ConfigPath = Join-Path $env:USERPROFILE '.oci\config'
$SshPublicKeyPath = Join-Path $env:USERPROFILE '.ssh\nextgen_oracle_2026.pub'
$StateDirectory = Join-Path $env:USERPROFILE '.oci\nextgen-engine-retry'
$LogPath = Join-Path $StateDirectory 'retry.log'
$SuccessPath = Join-Path $StateDirectory 'created.json'
$ResourceCachePath = Join-Path $StateDirectory 'resources.json'
$LockPath = Join-Path $StateDirectory 'retry.lock'
$ScheduledTaskName = 'Nextgen Oracle Capacity Retry'

if (-not (Test-Path -LiteralPath $Oci)) {
    throw "OCI CLI was not found at $Oci"
}
if (-not (Test-Path -LiteralPath $ConfigPath)) {
    throw "OCI config was not found at $ConfigPath"
}
if (-not (Test-Path -LiteralPath $SshPublicKeyPath)) {
    throw "VM SSH public key was not found at $SshPublicKeyPath"
}

New-Item -ItemType Directory -Path $StateDirectory -Force | Out-Null

function Write-RetryLog {
    param([string]$Message)
    $line = '{0:u} {1}' -f (Get-Date), $Message
    Add-Content -LiteralPath $LogPath -Value $line -Encoding UTF8
    if ($ShowOutput) { Write-Output $line }
}

function Get-OciProfileValue {
    param([Parameter(Mandatory)][string]$Name)

    $insideProfile = $false
    foreach ($line in Get-Content -LiteralPath $ConfigPath) {
        $trimmed = $line.Trim()
        if ($trimmed -match '^\[(.+)\]$') {
            $insideProfile = ($Matches[1] -eq $Profile)
            continue
        }
        if ($insideProfile -and $trimmed -match ('^{0}\s*=\s*(.+)$' -f [regex]::Escape($Name))) {
            return $Matches[1].Trim()
        }
    }
    throw "The '$Name' value is missing from OCI profile [$Profile]."
}

function Invoke-Oci {
    param(
        [Parameter(Mandatory)][string[]]$CommandArguments,
        [switch]$AllowFailure
    )

    $token = [guid]::NewGuid().ToString('N')
    $stdoutPath = Join-Path $StateDirectory "$token.stdout"
    $stderrPath = Join-Path $StateDirectory "$token.stderr"
    $previousErrorActionPreference = $ErrorActionPreference

    try {
        # Windows PowerShell converts native stderr lines into error records. Keep
        # them non-terminating here so the CLI exit code and complete error body
        # can be classified below (for example, normal capacity exhaustion).
        $ErrorActionPreference = 'Continue'
        & $Oci @CommandArguments 1> $stdoutPath 2> $stderrPath
        $exitCode = $LASTEXITCODE
        $ErrorActionPreference = $previousErrorActionPreference
        $stdout = if (Test-Path -LiteralPath $stdoutPath) { Get-Content -LiteralPath $stdoutPath -Raw } else { '' }
        $stderr = if (Test-Path -LiteralPath $stderrPath) { Get-Content -LiteralPath $stderrPath -Raw } else { '' }

        if ($exitCode -ne 0 -and -not $AllowFailure) {
            $message = ($stderr + "`n" + $stdout).Trim()
            throw "OCI CLI failed with exit code $exitCode. $message"
        }

        return [pscustomobject]@{
            ExitCode = $exitCode
            Stdout = $stdout
            Stderr = $stderr
        }
    }
    finally {
        $ErrorActionPreference = $previousErrorActionPreference
        Remove-Item -LiteralPath $stdoutPath, $stderrPath -Force -ErrorAction SilentlyContinue
    }
}

function Invoke-OciJson {
    param(
        [Parameter(Mandatory)][string[]]$CommandArguments,
        [switch]$AllowEmpty
    )

    $common = @('--profile', $Profile, '--region', $Region, '--output', 'json', '--no-retry')
    $result = Invoke-Oci -CommandArguments ($CommandArguments + $common)
    if ([string]::IsNullOrWhiteSpace($result.Stdout)) {
        if ($AllowEmpty) { return $null }
        throw "OCI CLI returned no JSON for: $($CommandArguments -join ' ')"
    }

    # Wait commands can print a human progress line before the JSON payload.
    $jsonText = $result.Stdout.Trim()
    $objectStart = $jsonText.IndexOf('{')
    $arrayStart = $jsonText.IndexOf('[')
    $starts = @($objectStart, $arrayStart) | Where-Object { $_ -ge 0 }
    if ($starts.Count -gt 0) {
        $payloadStart = ($starts | Measure-Object -Minimum).Minimum
        if ($payloadStart -gt 0) {
            $jsonText = $jsonText.Substring($payloadStart)
        }
    }
    return $jsonText | ConvertFrom-Json
}

function Get-FirstDataItem {
    param($Response)
    if ($null -eq $Response -or $null -eq $Response.data) { return $null }
    return @($Response.data) | Select-Object -First 1
}

function Find-OciResource {
    param(
        [Parameter(Mandatory)][string]$ResourceType,
        [Parameter(Mandatory)][string]$Name,
        [Parameter(Mandatory)][string]$CompartmentId
    )

    $escapedName = $Name.Replace("'", "''")
    $queryText = "query $ResourceType resources where displayName = '$escapedName'"
    $response = Invoke-OciJson -CommandArguments @(
        'search', 'resource', 'structured-search',
        '--query-text', $queryText
    ) -AllowEmpty
    if ($null -eq $response -or $null -eq $response.data) { return $null }
    return @($response.data.items) |
        Where-Object { $_.'compartment-id' -eq $CompartmentId } |
        Sort-Object 'time-created' -Descending |
        Select-Object -First 1
}

function Wait-OciLifecycleState {
    param(
        [Parameter(Mandatory)][string[]]$GetArguments,
        [string]$State = 'AVAILABLE',
        [int]$Attempts = 30
    )

    for ($attempt = 0; $attempt -lt $Attempts; $attempt++) {
        $response = Invoke-OciJson -CommandArguments $GetArguments
        if ($response.data.'lifecycle-state' -eq $State) {
            return $response.data
        }
        Start-Sleep -Seconds 2
    }
    throw "Resource did not reach $State after $Attempts checks."
}

function Save-OciJsonArgument {
    param(
        [Parameter(Mandatory)][string]$Name,
        [Parameter(Mandatory)][string]$Json
    )

    $path = Join-Path $StateDirectory $Name
    [System.IO.File]::WriteAllText($path, $Json, [System.Text.UTF8Encoding]::new($false))
    return "file://$path"
}

$lockStream = $null
try {
    try {
        $lockStream = [System.IO.File]::Open($LockPath, 'OpenOrCreate', 'ReadWrite', 'None')
    }
    catch [System.IO.IOException] {
        Write-RetryLog 'Another retry is already running; this scheduled attempt is exiting.'
        exit 0
    }

    if (Test-Path -LiteralPath $SuccessPath) {
        Write-RetryLog 'A successful instance marker already exists; no API request was made.'
        exit 0
    }

    if ($Ocpus -ne 2 -or $MemoryGB -ne 12) {
        throw 'This automation is safety-locked to the requested Always Free 2 OCPU / 12 GB allocation.'
    }

    $compartmentId = Get-OciProfileValue -Name 'tenancy'
    Write-RetryLog "Starting capacity attempt for $DisplayName ($Ocpus OCPU / $MemoryGB GB)."

    $adResponse = Invoke-OciJson -CommandArguments @('iam', 'availability-domain', 'list', '--compartment-id', $compartmentId)
    $availabilityDomain = (Get-FirstDataItem -Response $adResponse).name
    if ([string]::IsNullOrWhiteSpace($availabilityDomain)) {
        throw 'Oracle returned no availability domain for this tenancy.'
    }

    $existingInstance = Find-OciResource -ResourceType 'instance' -Name $DisplayName -CompartmentId $compartmentId
    if ($null -ne $existingInstance -and $existingInstance.'lifecycle-state' -notin @('PROVISIONING', 'STARTING', 'RUNNING')) {
        $existingInstance = $null
    }

    if ($null -ne $existingInstance) {
        [pscustomobject]@{
            createdAt = (Get-Date).ToUniversalTime().ToString('o')
            instanceId = $existingInstance.identifier
            displayName = $existingInstance.'display-name'
            lifecycleState = $existingInstance.'lifecycle-state'
            shape = $existingInstance.shape
            ocpus = $Ocpus
            memoryGB = $MemoryGB
            note = 'Detected an existing active instance; no launch request was made.'
        } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $SuccessPath -Encoding UTF8
        Write-RetryLog "Existing active instance detected ($($existingInstance.'lifecycle-state')); retries are complete."
        exit 0
    }

    $cachedResources = $null
    if (Test-Path -LiteralPath $ResourceCachePath) {
        try {
            $cachedResources = Get-Content -LiteralPath $ResourceCachePath -Raw | ConvertFrom-Json
        }
        catch {
            Write-RetryLog 'Ignoring an unreadable resource cache and rediscovering the network.'
        }
    }

    if ($null -ne $cachedResources -and -not [string]::IsNullOrWhiteSpace($cachedResources.subnetId)) {
        $subnet = [pscustomobject]@{ id = $cachedResources.subnetId }
        Write-RetryLog 'Using the validated cached public subnet.'
    }
    else {
    $vcnSearch = Find-OciResource -ResourceType 'vcn' -Name 'nextgen-vcn' -CompartmentId $compartmentId
    $vcn = if ($null -ne $vcnSearch) {
        (Invoke-OciJson -CommandArguments @('network', 'vcn', 'get', '--vcn-id', $vcnSearch.identifier)).data
    } else {
        $null
    }

    if ($null -eq $vcn) {
        Write-RetryLog 'Creating the dedicated nextgen-vcn network.'
        $vcnResponse = Invoke-OciJson -CommandArguments @(
            'network', 'vcn', 'create',
            '--compartment-id', $compartmentId,
            '--cidr-block', '10.0.0.0/16',
            '--display-name', 'nextgen-vcn',
            '--dns-label', 'nextgen'
        )
        $vcn = Wait-OciLifecycleState -GetArguments @('network', 'vcn', 'get', '--vcn-id', $vcnResponse.data.id)
    }

    $gatewaySearch = Find-OciResource -ResourceType 'internetgateway' -Name 'nextgen-internet-gateway' -CompartmentId $compartmentId
    $gateway = if ($null -ne $gatewaySearch) {
        (Invoke-OciJson -CommandArguments @('network', 'internet-gateway', 'get', '--ig-id', $gatewaySearch.identifier)).data
    } else {
        $null
    }

    if ($null -eq $gateway) {
        Write-RetryLog 'Creating the public internet gateway.'
        $gatewayResponse = Invoke-OciJson -CommandArguments @(
            'network', 'internet-gateway', 'create',
            '--compartment-id', $compartmentId,
            '--vcn-id', $vcn.id,
            '--display-name', 'nextgen-internet-gateway',
            '--is-enabled', 'true'
        )
        $gateway = Wait-OciLifecycleState -GetArguments @('network', 'internet-gateway', 'get', '--ig-id', $gatewayResponse.data.id)
    }

    $routeRules = ConvertTo-Json -InputObject @(
        @{
            destination = '0.0.0.0/0'
            destinationType = 'CIDR_BLOCK'
            networkEntityId = $gateway.id
        }
    ) -Depth 5 -Compress
    $routeRulesArgument = Save-OciJsonArgument -Name 'route-rules.json' -Json $routeRules
    Invoke-OciJson -CommandArguments @(
        'network', 'route-table', 'update',
        '--rt-id', $vcn.'default-route-table-id',
        '--route-rules', $routeRulesArgument,
        '--force'
    ) | Out-Null

    $securitySearch = Find-OciResource -ResourceType 'securitylist' -Name 'nextgen-public-security' -CompartmentId $compartmentId
    $securityList = if ($null -ne $securitySearch) {
        (Invoke-OciJson -CommandArguments @('network', 'security-list', 'get', '--security-list-id', $securitySearch.identifier)).data
    } else {
        $null
    }

    if ($null -eq $securityList) {
        Write-RetryLog 'Creating SSH, HTTP, and HTTPS firewall rules.'
        $ingressRules = ConvertTo-Json -InputObject @(
            @{ protocol = '6'; source = '0.0.0.0/0'; tcpOptions = @{ destinationPortRange = @{ min = 22; max = 22 } } },
            @{ protocol = '6'; source = '0.0.0.0/0'; tcpOptions = @{ destinationPortRange = @{ min = 80; max = 80 } } },
            @{ protocol = '6'; source = '0.0.0.0/0'; tcpOptions = @{ destinationPortRange = @{ min = 443; max = 443 } } },
            @{ protocol = '1'; source = '0.0.0.0/0'; icmpOptions = @{ type = 3; code = 4 } }
        ) -Depth 8 -Compress
        $egressRules = ConvertTo-Json -InputObject @(
            @{ protocol = 'all'; destination = '0.0.0.0/0' }
        ) -Depth 5 -Compress
        $ingressRulesArgument = Save-OciJsonArgument -Name 'ingress-rules.json' -Json $ingressRules
        $egressRulesArgument = Save-OciJsonArgument -Name 'egress-rules.json' -Json $egressRules

        $securityResponse = Invoke-OciJson -CommandArguments @(
            'network', 'security-list', 'create',
            '--compartment-id', $compartmentId,
            '--vcn-id', $vcn.id,
            '--display-name', 'nextgen-public-security',
            '--ingress-security-rules', $ingressRulesArgument,
            '--egress-security-rules', $egressRulesArgument
        )
        $securityList = Wait-OciLifecycleState -GetArguments @('network', 'security-list', 'get', '--security-list-id', $securityResponse.data.id)
    }

    $subnetSearch = Find-OciResource -ResourceType 'subnet' -Name 'nextgen-public-subnet' -CompartmentId $compartmentId
    $subnet = if ($null -ne $subnetSearch) {
        (Invoke-OciJson -CommandArguments @('network', 'subnet', 'get', '--subnet-id', $subnetSearch.identifier)).data
    } else {
        $null
    }

    if ($null -eq $subnet) {
        Write-RetryLog 'Creating the public subnet.'
        $securityListIds = ConvertTo-Json -InputObject @($securityList.id) -Compress
        $securityListIdsArgument = Save-OciJsonArgument -Name 'security-list-ids.json' -Json $securityListIds
        $subnetResponse = Invoke-OciJson -CommandArguments @(
            'network', 'subnet', 'create',
            '--compartment-id', $compartmentId,
            '--vcn-id', $vcn.id,
            '--cidr-block', '10.0.0.0/24',
            '--display-name', 'nextgen-public-subnet',
            '--dns-label', 'public',
            '--route-table-id', $vcn.'default-route-table-id',
            '--security-list-ids', $securityListIdsArgument,
            '--prohibit-public-ip-on-vnic', 'false'
        )
        $subnet = Wait-OciLifecycleState -GetArguments @('network', 'subnet', 'get', '--subnet-id', $subnetResponse.data.id)
    }

    [pscustomobject]@{
        validatedAt = (Get-Date).ToUniversalTime().ToString('o')
        vcnId = $vcn.id
        internetGatewayId = $gateway.id
        securityListId = $securityList.id
        subnetId = $subnet.id
    } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $ResourceCachePath -Encoding UTF8
    }

    if ($SetupOnly) {
        Write-RetryLog 'Setup-only validation completed; no instance launch was attempted.'
        exit 0
    }

    $imagesResponse = Invoke-OciJson -CommandArguments @(
        'compute', 'image', 'list',
        '--compartment-id', $compartmentId,
        '--shape', 'VM.Standard.A1.Flex',
        '--operating-system', 'Canonical Ubuntu',
        '--all'
    )
    $image = @($imagesResponse.data) |
        Where-Object { $_.'display-name' -match '^Canonical-Ubuntu-24\.04-Minimal-aarch64-' } |
        Sort-Object 'time-created' -Descending |
        Select-Object -First 1
    if ($null -eq $image) {
        throw 'No compatible Canonical Ubuntu 24.04 Minimal aarch64 image was found.'
    }

    $shapeConfig = @{
        ocpus = [double]$Ocpus
        memoryInGBs = [double]$MemoryGB
    } | ConvertTo-Json -Compress
    $shapeConfigArgument = Save-OciJsonArgument -Name 'shape-config.json' -Json $shapeConfig

    Write-RetryLog "Requesting VM capacity with image $($image.'display-name')."
    $launchArguments = @(
        'compute', 'instance', 'launch',
        '--availability-domain', $availabilityDomain,
        '--compartment-id', $compartmentId,
        '--subnet-id', $subnet.id,
        '--display-name', $DisplayName,
        '--hostname-label', 'nextgen-engine',
        '--shape', 'VM.Standard.A1.Flex',
        '--shape-config', $shapeConfigArgument,
        '--image-id', $image.id,
        '--boot-volume-size-in-gbs', $BootVolumeGB.ToString(),
        '--assign-public-ip', 'true',
        '--ssh-authorized-keys-file', $SshPublicKeyPath,
        '--profile', $Profile,
        '--region', $Region,
        '--output', 'json',
        '--no-retry'
    )
    $launchResult = Invoke-Oci -CommandArguments $launchArguments -AllowFailure

    if ($launchResult.ExitCode -ne 0) {
        $failure = ($launchResult.Stderr + "`n" + $launchResult.Stdout).Trim()
        if ($failure -match 'Out of (host )?capacity|OutOfHostCapacity') {
            Write-RetryLog 'Oracle still reports A1 capacity unavailable. The next scheduled attempt will retry.'
            exit 0
        }
        if ($failure -match 'TooManyRequests|"status"\s*:\s*429|too many requests') {
            Write-RetryLog 'Oracle temporarily rate-limited the launch request. The next scheduled attempt will retry.'
            exit 0
        }
        throw "Oracle rejected the launch for a non-capacity reason. $failure"
    }

    $launchResponse = $launchResult.Stdout | ConvertFrom-Json
    $instance = $launchResponse.data
    if ($null -eq $instance -or [string]::IsNullOrWhiteSpace($instance.id)) {
        throw 'Oracle returned success without an instance identifier.'
    }

    $publicIp = $null
    for ($probe = 0; $probe -lt 20 -and [string]::IsNullOrWhiteSpace($publicIp); $probe++) {
        Start-Sleep -Seconds 15
        $attachmentsResponse = Invoke-OciJson -CommandArguments @(
            'compute', 'vnic-attachment', 'list',
            '--compartment-id', $compartmentId,
            '--instance-id', $instance.id,
            '--all'
        ) -AllowEmpty
        $attachment = @($attachmentsResponse.data) |
            Where-Object { $_.'lifecycle-state' -eq 'ATTACHED' } |
            Select-Object -First 1
        if ($null -ne $attachment) {
            $vnicResponse = Invoke-OciJson -CommandArguments @('network', 'vnic', 'get', '--vnic-id', $attachment.'vnic-id')
            $publicIp = $vnicResponse.data.'public-ip'
        }
    }

    [pscustomobject]@{
        createdAt = (Get-Date).ToUniversalTime().ToString('o')
        instanceId = $instance.id
        displayName = $DisplayName
        lifecycleState = $instance.'lifecycle-state'
        publicIp = $publicIp
        shape = 'VM.Standard.A1.Flex'
        ocpus = $Ocpus
        memoryGB = $MemoryGB
        bootVolumeGB = $BootVolumeGB
        image = $image.'display-name'
        region = $Region
        availabilityDomain = $availabilityDomain
    } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $SuccessPath -Encoding UTF8

    Write-RetryLog "SUCCESS: Oracle created $DisplayName. Public IP: $publicIp"
    try {
        Disable-ScheduledTask -TaskName $ScheduledTaskName -ErrorAction Stop | Out-Null
        Write-RetryLog 'The scheduled retry task disabled itself after success.'
    }
    catch {
        Write-RetryLog 'The success marker is active; later scheduled runs will exit without making API requests.'
    }
}
catch {
    Write-RetryLog "ERROR: $($_.Exception.Message)"
    exit 1
}
finally {
    if ($null -ne $lockStream) {
        $lockStream.Dispose()
    }
}
