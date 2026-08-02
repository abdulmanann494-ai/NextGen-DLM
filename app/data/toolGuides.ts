/* Editorial content shown beneath each tool workspace.
   Keyed by "category/slug". Every entry is written for the specific tool — the
   point is that a visitor and a search engine both get something worth reading,
   so generic filler would defeat the purpose. Tools without an entry simply render
   no guide section. */

export type ToolGuide = {
  /** One short paragraph: what it does and who it is for. */
  intro: string;
  /** Ordered steps for using the tool. */
  steps: Array<{ title: string; text: string }>;
  /** Concrete situations where this tool is the right choice. */
  useCases: string[];
  /** Honest constraints. Stated plainly, in keeping with the rest of the site. */
  limits: string[];
  /** Rendered as an accordion and published as FAQPage structured data. */
  faqs: Array<{ question: string; answer: string }>;
};

export const toolGuides: Record<string, ToolGuide> = {
  "image/compress-image": {
    intro:
      "Large photos slow down websites, fill up email attachments, and get rejected by upload forms. This compressor re-encodes an image at a lower quality setting so the file gets smaller while the picture still looks right. Everything happens inside your browser tab, so the photo never leaves your device.",
    steps: [
      {
        title: "Add your image",
        text: "Drop a JPG, PNG, WebP, or HEIC file onto the upload area, or use the Choose file button. The original stays untouched on your device.",
      },
      {
        title: "Set the quality",
        text: "Move the quality slider and watch the before-and-after preview. Around 70% is the usual sweet spot — noticeably smaller with no obvious loss. Below about 50% you will start to see soft edges and blotchy areas in flat colour.",
      },
      {
        title: "Pick an output format",
        text: "JPG is the safest for photographs and universally supported. WebP is typically 25–35% smaller again at the same visual quality, and is supported by every current browser. PNG only makes sense when you need a transparent background.",
      },
      {
        title: "Check the numbers, then download",
        text: "The result panel shows the original size, the new size, and the percentage saved. If the saving is not enough, lower the quality and look again before downloading.",
      },
    ],
    useCases: [
      "Getting a photo under an upload limit, such as a 2 MB form or a job application portal",
      "Speeding up a web page where large hero images are the bottleneck",
      "Emailing a batch of holiday or event photos without hitting the attachment cap",
      "Shrinking phone photos, which are often 4–6 MB each straight off the camera",
      "Preparing images for a slide deck or document so the file stays manageable",
    ],
    limits: [
      "Compression is lossy. Detail removed to save space cannot be recovered later, so keep your original.",
      "An image that has already been heavily compressed has little left to remove — expect a smaller saving.",
      "Screenshots, line art, and text-heavy images compress poorly as JPG and often look better as PNG or WebP.",
      "Very large files depend on your device's available memory, since the work runs in the browser tab.",
      "This changes file size, not dimensions. Use the Image Resizer if you need fewer pixels.",
    ],
    faqs: [
      {
        question: "Does compressing an image reduce its quality?",
        answer:
          "Yes, but usually not in a way you can see. JPG and WebP compression discards detail your eye is least likely to notice. At 70–80% quality most photographs look identical to the original while being far smaller. The loss becomes visible below roughly 50%, especially around sharp edges and in large areas of flat colour.",
      },
      {
        question: "Are my photos uploaded to a server?",
        answer:
          "No. This tool reads and re-encodes the image in your browser tab using your own device. The file is never sent anywhere, which is why it still works if your connection drops after the page has loaded.",
      },
      {
        question: "What is the best format to compress to?",
        answer:
          "Use JPG for photographs when you need it to open anywhere. Use WebP when the destination is a website — it is typically 25–35% smaller than JPG at matching quality. Use PNG only when you need transparency, as PNG is lossless and will not shrink much.",
      },
      {
        question: "How do I get an image under a specific file size?",
        answer:
          "Lower the quality slider and watch the reported output size, which updates as you adjust it. If you cannot reach the target without the image looking poor, reduce the dimensions first with the Image Resizer — halving width and height cuts the pixel count to a quarter, which does far more than quality alone.",
      },
      {
        question: "Why did my file barely get smaller?",
        answer:
          "The image was probably already compressed. A photo saved from a messaging app or downloaded from social media has usually been optimised once already, so there is little redundant data left. Files exported straight from a camera or phone have the most to gain.",
      },
      {
        question: "Can I compress several images at once?",
        answer:
          "This workspace handles one image at a time so you can judge the quality trade-off for each. For a set of photos that all need the same treatment, run them one after another with the same quality setting.",
      },
    ],
  },
  "image/jpg-to-png": {
    intro:
      "JPG is ideal for photographs, but it cannot store transparent pixels and repeated editing can introduce visible compression marks. This converter creates a PNG copy in your browser, giving you a widely supported lossless file for design apps, presentations, screenshots, and workflows that require PNG input.",
    steps: [
      { title: "Choose the JPG", text: "Drop the source photo into the workspace or choose it from your device. The preview lets you confirm that you selected the right file before conversion." },
      { title: "Review the source", text: "Check the displayed dimensions and appearance. Conversion changes the file container; it does not invent missing detail or restore quality already removed by JPG compression." },
      { title: "Convert to PNG", text: "Run the converter to decode the JPG and draw it into a new PNG. Processing stays in the browser and the original file is not changed." },
      { title: "Download and check the size", text: "Save the PNG copy and compare its size with the original. PNG files made from photographs are often larger, which is normal for lossless encoding." },
    ],
    useCases: [
      "Supplying a PNG to a design, publishing, or presentation tool that rejects JPG",
      "Creating a lossless working copy before adding text, annotations, or graphic elements",
      "Standardising mixed image files for a document or asset library",
      "Preparing a JPG for a workflow that will add transparency in a separate editor",
    ],
    limits: [
      "Converting to PNG does not improve sharpness or undo JPG artefacts already present in the source.",
      "A photograph usually becomes larger as PNG because PNG preserves pixel data without photographic compression.",
      "The converted background remains opaque; conversion alone cannot automatically remove it.",
      "Colour profiles and non-visual metadata may not be retained when the image is re-encoded in the browser.",
    ],
    faqs: [
      { question: "Does JPG to PNG improve image quality?", answer: "No. The new PNG avoids adding another round of JPG compression, but it can only preserve the pixels available in the source. Blur, noise, and block artefacts already visible in the JPG remain visible." },
      { question: "Will the PNG have a transparent background?", answer: "Not automatically. JPG has no transparency channel, so every source pixel is opaque. You need a background-removal or image-editing tool to create transparent areas." },
      { question: "Why is my PNG larger than the JPG?", answer: "PNG uses lossless compression, while JPG is designed to discard subtle photographic detail to reduce size. Photos contain complex colour changes, so their PNG versions are commonly several times larger." },
      { question: "Is the image uploaded during conversion?", answer: "No. The browser reads the JPG and creates the PNG locally on your device. The selected image is not sent to the site backend." },
      { question: "When should I keep the original JPG instead?", answer: "Keep JPG for photos on websites, email, and storage when file size matters. Use PNG when a specific workflow requires it, when you will add transparency later, or when preserving exact rendered pixels matters more than size." },
    ],
  },
  "image/png-to-jpg": {
    intro:
      "PNG is excellent for transparent graphics and crisp interface artwork, but photographic PNG files can be unnecessarily large. This tool creates a compact JPG copy locally in your browser, making the image easier to email, upload, or publish where transparency is not required.",
    steps: [
      { title: "Add the PNG", text: "Choose a PNG file and inspect the preview. Pay particular attention to transparent areas, because JPG cannot store transparency." },
      { title: "Set the quality", text: "Choose a quality level that balances clarity and file size. Higher quality protects fine detail; a moderate setting is normally enough for photographs and web images." },
      { title: "Create the JPG", text: "Run the conversion. The browser flattens the pixels onto an opaque background and encodes a new JPG without modifying the original PNG." },
      { title: "Inspect before using it", text: "Check small text, logos, gradients, and the former transparent edges. Download the result only when those areas still look clean enough for their destination." },
    ],
    useCases: [
      "Reducing a large photographic PNG before attaching it to an email",
      "Preparing an image for a form or marketplace that accepts JPG but not PNG",
      "Making web photographs lighter when they do not need transparency",
      "Creating a broadly compatible photo file for older software or devices",
    ],
    limits: [
      "JPG has no transparency, so transparent and semi-transparent pixels must be flattened.",
      "The conversion is lossy and can soften text, icons, screenshots, and sharp graphic edges.",
      "Repeatedly editing and saving the JPG can add more compression artefacts each time.",
      "Converting a simple logo may produce a larger or worse-looking file than the original PNG.",
    ],
    faqs: [
      { question: "What happens to transparent PNG areas?", answer: "They are flattened because JPG supports only opaque pixels. Check the preview around logos, shadows, and cut-out subjects before downloading." },
      { question: "How much smaller will the JPG be?", answer: "It depends on the image. Detailed photographs often shrink substantially, while flat graphics with a few colours may already be more efficient as PNG and gain little." },
      { question: "Is JPG suitable for screenshots?", answer: "Usually not when the screenshot contains small text or interface lines. JPG can create halos and fuzzy edges; PNG or WebP is normally a cleaner choice for that material." },
      { question: "Does this change the image dimensions?", answer: "No. The converter keeps the pixel width and height and changes the encoding format. Use the Image Resizer separately if the dimensions also need to change." },
      { question: "Does the file leave my device?", answer: "No. Decoding, flattening, and JPG encoding happen inside the current browser tab." },
    ],
  },
  "image/image-to-webp": {
    intro:
      "WebP combines strong photographic compression with support for transparency, making it a practical modern format for websites and web applications. This converter turns a common image into a WebP file inside your browser so you can reduce transfer size without sending the source to a server.",
    steps: [
      { title: "Choose an image", text: "Add the JPG, PNG, HEIC, or other supported image you want to optimise for the web. Confirm the preview and source dimensions." },
      { title: "Choose a useful quality", text: "Set the quality according to the content. Photographs tolerate a moderate setting well; screenshots and graphics with text benefit from a higher setting." },
      { title: "Convert locally", text: "Start the conversion and let the browser decode and re-encode the pixels as WebP. The source remains unchanged on your device." },
      { title: "Compare and download", text: "Compare the new size and preview with the original. Zoom into faces, text, and sharp edges before using the WebP on a production page." },
    ],
    useCases: [
      "Optimising hero photographs and article images for faster page loads",
      "Replacing oversized PNG screenshots while keeping acceptable edge quality",
      "Keeping transparent artwork in a format that is often smaller than PNG",
      "Preparing responsive website assets for current browsers",
    ],
    limits: [
      "Very old applications may not open WebP even though current browsers support it.",
      "Lossy settings remove image detail; keep the original master file for future editing.",
      "Already-optimised JPG or WebP sources may show only a modest reduction.",
      "Animated images are not preserved by this single-image conversion workflow.",
    ],
    faqs: [
      { question: "Is WebP better than JPG?", answer: "For many web photographs, WebP reaches a similar visual quality at a smaller size and can also support transparency. JPG remains useful when maximum compatibility with older software matters." },
      { question: "Can WebP keep a transparent background?", answer: "Yes. Unlike JPG, WebP can represent transparent pixels. Inspect the converted preview to confirm that soft edges and shadows were retained as expected." },
      { question: "Do all browsers support WebP?", answer: "All current major desktop and mobile browsers support WebP. Compatibility concerns mainly involve old browsers, legacy desktop programs, or specialised publishing systems." },
      { question: "Why is the WebP not much smaller?", answer: "The source may already be efficiently compressed, or the chosen quality may be very high. Complex images also need more data. Lower the quality gradually while watching the preview." },
      { question: "Is the conversion private?", answer: "Yes. The image is processed locally in your browser and is not uploaded to the application backend." },
    ],
  },
  "image/heic-to-jpg": {
    intro:
      "Many phones store photos as HEIC because it saves space, but some websites, Windows programs, and document systems still expect JPG. This converter decodes compatible HEIC or HEIF photos in your browser and creates a broadly supported JPG copy while leaving the original untouched.",
    steps: [
      { title: "Select the phone photo", text: "Choose a HEIC or HEIF image from your device. Large camera files can take a moment to decode, especially on older phones and laptops." },
      { title: "Check orientation and colour", text: "Review the displayed photo after decoding. Confirm that portrait orientation, brightness, and colours match the original before continuing." },
      { title: "Convert to JPG", text: "Run the converter to render the decoded image into a standard JPG. Processing occurs locally and does not overwrite the HEIC file." },
      { title: "Download the compatible copy", text: "Save the JPG and use it in upload forms, email, documents, or software that could not read the original format." },
    ],
    useCases: [
      "Uploading an iPhone photo to a website that rejects HEIC",
      "Opening phone pictures in older Windows or office software",
      "Sending a universally readable photo attachment",
      "Preparing HEIC photos for websites, presentations, or online marketplaces",
    ],
    limits: [
      "Some HEIC variants or device-specific encodings may not decode in every browser.",
      "JPG does not preserve HEIC features such as depth information, bursts, or Live Photo video.",
      "High-dynamic-range colour may look different after conversion to a standard JPG colour space.",
      "The JPG may be larger than the HEIC because HEIC uses newer, more efficient compression.",
    ],
    faqs: [
      { question: "Why do iPhones use HEIC?", answer: "HEIC normally stores high-quality phone photos in less space than JPG. The trade-off is that older apps and some upload forms still do not recognise it." },
      { question: "Will converting HEIC to JPG lower quality?", answer: "There can be a small loss because JPG re-encodes the decoded pixels. At a sensible quality setting it is usually difficult to notice for sharing and everyday printing." },
      { question: "Does this convert Live Photos?", answer: "It converts the still-image component only. The short motion clip, depth map, and other Apple-specific data are not included in the JPG." },
      { question: "Why is my converted photo rotated incorrectly?", answer: "Phone orientation is often stored as metadata rather than baked into the pixels. The converter attempts to render the displayed orientation, but unusual files should be checked before use." },
      { question: "Is my phone photo uploaded?", answer: "No. A compatible browser decodes the HEIC and creates the JPG locally on your device." },
    ],
  },
  "image/resize-image": {
    intro:
      "Image dimensions control how many pixels a file contains. Reducing width and height is often the most effective way to make a photo lighter, while enlarging can prepare a small image for a larger layout. This resizer works locally and lets you control the output dimensions without changing the original.",
    steps: [
      { title: "Add the source image", text: "Choose an image and note its original width and height. Starting dimensions help you avoid accidentally enlarging a file that is already large enough." },
      { title: "Enter the target size", text: "Set the required width and height and choose how the image should fit. Keep the proportions linked when you want to avoid stretching faces, circles, and text." },
      { title: "Resize and preview", text: "Run the tool to resample the image in the browser. Inspect the preview for softness, distortion, or cropping at the chosen dimensions." },
      { title: "Download the new copy", text: "Save the resized result with a descriptive filename. Keep the original if you may need a larger version later." },
    ],
    useCases: [
      "Reducing a camera photo before placing it on a website",
      "Meeting exact pixel requirements for profiles, forms, or marketplaces",
      "Creating smaller email and document images without changing the source",
      "Preparing consistent dimensions for a gallery or product catalogue",
    ],
    limits: [
      "Enlarging cannot recreate fine detail that was not present in the original.",
      "Changing width and height independently can stretch or squash the subject.",
      "A smaller pixel size usually reduces file size, but the exact saving also depends on format and quality.",
      "Repeated resizing can soften edges, so perform edits from the best available original.",
    ],
    faqs: [
      { question: "What is the difference between resizing and compressing?", answer: "Resizing changes the number of pixels. Compressing changes how efficiently those pixels are stored. Reducing dimensions often creates the largest saving; compression can then reduce the file further." },
      { question: "How do I resize without distortion?", answer: "Keep the original aspect ratio locked or use a fit mode that preserves proportions. If the target shape differs, crop the image instead of forcing both dimensions." },
      { question: "Will making an image larger improve quality?", answer: "No ordinary resize can restore genuine detail. Enlargement creates additional pixels by estimating between existing ones, which may look smoother but not truly sharper." },
      { question: "What dimensions should I use for a website?", answer: "Use the smallest dimensions that cover the image's largest displayed size, allowing extra pixels for high-density screens when needed. Avoid uploading a full camera image for a small card." },
      { question: "Does resizing happen on a server?", answer: "No. Your browser reads, resamples, and exports the image locally." },
    ],
  },
  "image/crop-image": {
    intro:
      "Cropping removes unwanted outer areas and changes the composition without stretching the subject. Use this browser-based cropper to focus attention, match a required aspect ratio, or remove distracting edges while keeping the source file safely unchanged.",
    steps: [
      { title: "Choose the photo", text: "Add an image and inspect the full frame. Identify the subject and any important details that must remain inside the crop." },
      { title: "Select an aspect ratio", text: "Choose the shape required by the destination, such as square, portrait, landscape, or the original ratio. The crop area updates without distorting the pixels." },
      { title: "Position the composition", text: "Move the focal point so faces, text, and key objects sit comfortably inside the selected frame. Leave breathing room where another service may crop thumbnails further." },
      { title: "Export the crop", text: "Create and download the cropped copy. Review the resulting dimensions before deleting or archiving the original." },
    ],
    useCases: [
      "Turning a landscape photograph into a square profile or product image",
      "Removing empty borders, clutter, or accidental objects near the edge",
      "Matching portrait and landscape ratios required by social platforms",
      "Improving composition by placing the subject away from distracting areas",
    ],
    limits: [
      "Pixels outside the crop are removed from the exported copy and cannot be recovered from that copy.",
      "A tight crop leaves fewer pixels and may look soft when displayed very large.",
      "Cropping changes framing but does not remove a background or isolate a subject.",
      "Important interface overlays on social platforms can cover edge content, so leave safe space.",
    ],
    faqs: [
      { question: "Does cropping reduce image quality?", answer: "The pixels kept inside the crop are not inherently degraded, but the output contains fewer total pixels. Enlarging a very small crop later can make it look soft." },
      { question: "What is an aspect ratio?", answer: "It is the relationship between width and height. A 1:1 image is square, 4:5 is a common portrait shape, and 16:9 is a wide landscape shape." },
      { question: "Can I restore the cropped-out area later?", answer: "Not from the exported crop. Keep the original image so you can create a different composition or recover removed areas later." },
      { question: "Should I crop or resize first?", answer: "Crop first when composition matters, then resize the chosen frame to its delivery dimensions. This avoids resizing pixels that will be discarded." },
      { question: "Is the photo processed privately?", answer: "Yes. Cropping and export occur in your browser; the photo is not uploaded to the application backend." },
    ],
  },
  "image/image-to-pdf": {
    intro:
      "A PDF keeps a set of pictures together in a predictable page-based document. This tool places one or more images into a downloadable PDF inside your browser, which is useful for scans, receipts, portfolios, and submissions that require one file instead of a folder of separate images.",
    steps: [
      { title: "Add the images", text: "Choose the JPG, PNG, WebP, HEIC, or other supported images you want to include. Add them in the order they should appear as PDF pages." },
      { title: "Review page settings", text: "Choose the page size, orientation, image fit, and margins appropriate for the content. Fit keeps the complete image visible; a fill option may crop edges to cover the page." },
      { title: "Create the document", text: "Run the tool to embed each image into a new PDF. The work is performed locally, so the selected pictures are not sent to a conversion service." },
      { title: "Open the PDF before sending", text: "Download and inspect every page for order, rotation, cropping, and readability. Keep the source images until the recipient accepts the document." },
    ],
    useCases: [
      "Combining photographed receipts or forms into one submission",
      "Turning scanned notes into a page-by-page PDF",
      "Sending a small visual portfolio as a single attachment",
      "Creating a printable document from product, property, or reference images",
    ],
    limits: [
      "The images remain pictures; words inside them do not become selectable text.",
      "Large or numerous photos can create a large PDF and use substantial browser memory.",
      "A low-resolution source will still look soft when enlarged to a full page.",
      "This workflow does not automatically correct perspective, glare, or shadows in photographed documents.",
    ],
    faqs: [
      { question: "Can I put several images into one PDF?", answer: "Yes. Select multiple supported images and place them in the desired order. Each is added to the generated document according to the page and fit settings." },
      { question: "Will text in my images be searchable?", answer: "No. The PDF contains the images as visual page content. Use an OCR workflow if you need searchable or copyable text." },
      { question: "Why is the generated PDF large?", answer: "The PDF must contain the image data. High-resolution photos and lossless PNG files can make it large. Resize or compress the images before creating the PDF when attachment size matters." },
      { question: "Which page orientation should I use?", answer: "Use portrait for phone scans and upright documents, and landscape for wide photographs or slides. Choose the orientation that wastes the least page space without rotating the subject." },
      { question: "Are the images uploaded?", answer: "No. The browser creates the PDF locally on your device." },
    ],
  },
  "image/gif-maker": {
    intro:
      "An animated GIF displays a sequence of still images in a loop and works in many chats, documents, and web pages without a video player. This maker combines your selected frames locally, with controls for timing, size, colours, and looping.",
    steps: [
      { title: "Choose the frames", text: "Select two or more images in the order they should play. Frames with consistent dimensions and composition create the smoothest animation." },
      { title: "Set timing and size", text: "Choose the delay or frame rate, output width, colour count, and loop behaviour. A smaller width and fewer colours reduce the file size." },
      { title: "Build the animation", text: "Start the tool and wait while the browser scales and encodes every frame. Longer sequences and large frames take more memory and processing time." },
      { title: "Preview the loop", text: "Watch the complete animation for pacing, jumps, and readability. Download only after checking the first-to-last transition as well as the individual frames." },
    ],
    useCases: [
      "Creating a short product or interface demonstration",
      "Animating a sequence of illustrations, diagrams, or progress steps",
      "Making a lightweight reaction or announcement for chat",
      "Showing before-and-after states in a repeating visual",
    ],
    limits: [
      "GIF supports a limited colour palette, so gradients and photographs can show banding or grain.",
      "Long, high-resolution animations become very large compared with modern video formats.",
      "GIF does not carry audio.",
      "Different frame sizes may be scaled or fitted, which can introduce borders or composition changes.",
    ],
    faqs: [
      { question: "How many images should I use?", answer: "Use only the frames needed to communicate the motion. More frames can look smoother but increase encoding time and file size. A short, focused sequence is normally easier to share." },
      { question: "How can I make the GIF smaller?", answer: "Reduce the output width, use fewer frames, increase the delay between frames, and lower the colour count. Cropping away unimportant areas before encoding also helps." },
      { question: "Why do the colours look different?", answer: "GIF uses a restricted palette rather than the millions of colours available in a normal photo. The encoder approximates colours, which is most visible in gradients, skies, and skin tones." },
      { question: "Can the GIF play only once?", answer: "Use the available loop setting to control repetition. Some viewers may still provide their own replay control after the animation ends." },
      { question: "Are the frames uploaded?", answer: "No. Frame preparation and GIF encoding happen in your browser." },
    ],
  },
  "image/image-to-text": {
    intro:
      "Image to Text uses optical character recognition (OCR) to identify English words inside a photo or screenshot. The recognition engine runs on your device, giving you editable text without uploading the image to a remote OCR service.",
    steps: [
      { title: "Choose a readable image", text: "Add a scan, screenshot, or photograph containing clear English text. Straight, high-contrast text on a plain background produces the most reliable result." },
      { title: "Prepare difficult sources", text: "Crop away irrelevant areas and rotate the image upright before recognition. For phone photos, reduce glare and make sure every line is in focus." },
      { title: "Run OCR", text: "Start extraction and allow the browser time to load the recognition engine and analyse the pixels. Large images can take longer on mobile devices." },
      { title: "Proofread the result", text: "Copy or download the recognised text, then compare names, dates, amounts, and punctuation with the source. OCR output should always be checked before important use." },
    ],
    useCases: [
      "Copying text from a screenshot that has no selectable layer",
      "Recovering paragraphs from a photographed page or printed note",
      "Turning a simple receipt or label into editable text",
      "Extracting draft text from a scan before cleaning it in a document editor",
    ],
    limits: [
      "Recognition is currently designed for English text and may misread other scripts.",
      "Handwriting, decorative fonts, curved text, and low-contrast backgrounds reduce accuracy.",
      "Tables and complex multi-column layouts may lose their original structure.",
      "OCR can confuse similar characters such as O and 0 or I and 1, so critical details need manual verification.",
    ],
    faqs: [
      { question: "How accurate is image OCR?", answer: "Accuracy depends mainly on source quality. A sharp, upright scan with dark printed text can be highly accurate; blur, glare, handwriting, and complex layouts create more mistakes." },
      { question: "Can it read handwriting?", answer: "It may recognise some neat handwriting, but the engine is intended primarily for printed English text. Treat handwritten results as a rough draft and proofread closely." },
      { question: "Does OCR preserve formatting?", answer: "The result focuses on readable text, not an exact reconstruction of fonts, columns, boxes, and page layout. Tables and multi-column documents may need manual reformatting." },
      { question: "Why is the first run slower?", answer: "The browser may need to load and initialise the OCR language data before analysing the image. Later runs in the same session can feel faster." },
      { question: "Is sensitive text sent to a server?", answer: "No. Recognition runs locally in your browser, but you should still review the output and avoid sharing it unless you intend to." },
    ],
  },
  "image/remove-metadata": {
    intro:
      "Photos can contain hidden metadata such as camera model, capture settings, editing software, dates, and sometimes location. This tool removes embedded image metadata by decoding the visible pixels and exporting a clean copy in your browser.",
    steps: [
      { title: "Choose the image", text: "Add the photo you intend to share. Keep the original separately if its date, location, or camera information may be useful later." },
      { title: "Review the visible picture", text: "Confirm that rotation and colour appear correct. Orientation is sometimes stored in metadata, so the exported pixels need to be visually checked." },
      { title: "Create a clean copy", text: "Run the tool to redraw and re-encode the visible image without copying the original metadata blocks." },
      { title: "Download and share the copy", text: "Use the newly exported file for sharing while keeping the source private. Do not overwrite the only original unless you are certain its metadata is unnecessary." },
    ],
    useCases: [
      "Removing GPS and device details before posting a personal photo",
      "Preparing client or portfolio images for public delivery",
      "Stripping editing-software and capture metadata from shared assets",
      "Creating a clean image copy for a website or document library",
    ],
    limits: [
      "Metadata removal cannot hide information visibly present in the picture, such as faces, signs, addresses, or reflections.",
      "Social and messaging services may add their own metadata after upload.",
      "Re-encoding can change file size and may introduce a small quality difference.",
      "Special colour profiles or device-specific image data may not carry into the cleaned copy.",
    ],
    faqs: [
      { question: "What metadata can a photo contain?", answer: "Common fields include capture time, camera and lens model, exposure settings, software, orientation, copyright, and sometimes GPS coordinates. The exact fields depend on the device and editing history." },
      { question: "Does removing metadata remove location information?", answer: "Re-encoding without the original metadata removes embedded GPS fields. It does not remove a visible landmark, address, map, or other clue shown in the image itself." },
      { question: "Will the picture look different?", answer: "It should remain visually similar, but browser re-encoding can slightly change compression, colour handling, or file size. Compare the clean copy before publishing it." },
      { question: "Should I delete the original?", answer: "Usually no. Keep the original in private storage because capture date, colour profile, and camera details can be useful for organisation, editing, or ownership records." },
      { question: "Is the image uploaded for cleaning?", answer: "No. The browser creates the metadata-free copy locally." },
    ],
  },
  "image/add-watermark": {
    intro:
      "A visible text watermark can identify ownership, label a draft, or discourage casual reuse. This tool places custom text over an image in your browser with controls for position, size, opacity, rotation, and tiling, while preserving the unmarked original.",
    steps: [
      { title: "Add the image", text: "Choose the highest-quality source available so the watermark and final export remain clear." },
      { title: "Write and style the mark", text: "Enter a short name, brand, status, or copyright notice. Adjust size, opacity, rotation, and repetition so it is readable without hiding the whole subject." },
      { title: "Place it deliberately", text: "Position the mark over an area where simple cropping will not remove it. For previews, a light repeated pattern can protect more of the frame than one corner label." },
      { title: "Export the watermarked copy", text: "Create and download the marked image. Keep the clean original separately for authorised delivery and future edits." },
    ],
    useCases: [
      "Labelling client proofs as draft or preview",
      "Adding a photographer, studio, or business name to public samples",
      "Marking internal images as confidential or not approved",
      "Creating branded reference images for listings and social posts",
    ],
    limits: [
      "A watermark discourages reuse but cannot technically prevent copying, screenshots, or editing.",
      "Marks placed only at an edge can often be removed by cropping.",
      "Heavy opacity or dense tiling can make the image difficult for legitimate viewers to judge.",
      "The text is baked into the exported pixels and cannot be edited separately afterward.",
    ],
    faqs: [
      { question: "Where should I place a watermark?", answer: "Place it where it overlaps meaningful image detail without covering the main subject. A corner is less intrusive but easy to crop; a subtle central or repeated mark is harder to remove." },
      { question: "What opacity should I use?", answer: "Use the lowest opacity that stays readable against both light and dark areas. Proof images often need a stronger mark than normal branded social content." },
      { question: "Does a watermark prove copyright?", answer: "It can communicate ownership or usage terms, but it is not a substitute for original records, contracts, registrations, or legal advice." },
      { question: "Can I remove the watermark later?", answer: "Not cleanly from the exported pixels. Keep an untouched original so you can create a new version without the mark." },
      { question: "Does watermarking upload my image?", answer: "No. Text rendering and export take place in the browser." },
    ],
  },
  "image/photo-collage": {
    intro:
      "A collage combines several photos into one organised image for sharing, comparison, or presentation. This maker arranges selected pictures in a browser-generated grid with adjustable spacing and corner treatment, producing one file without uploading the originals.",
    steps: [
      { title: "Select the photos", text: "Choose the images that belong together. A focused set with similar lighting or subject matter normally creates a stronger collage than many unrelated pictures." },
      { title: "Choose the layout", text: "Pick a grid or arrangement that fits the number and orientation of the photos. Set spacing and corner radius to match the intended style." },
      { title: "Check each crop", text: "Inspect how portrait and landscape photos fit their cells. Reorder or pre-crop an image if an important face or object is being cut off." },
      { title: "Create and download", text: "Render the combined image locally, review the full-size result, and save it for social media, documents, or printing." },
    ],
    useCases: [
      "Combining event highlights into one shareable image",
      "Showing before-and-after or multiple product angles",
      "Creating a mood board or visual summary for a document",
      "Placing several travel, property, or project photos into one post",
    ],
    limits: [
      "Small cells can hide detail, especially when too many images are placed in one collage.",
      "Mixed portrait and landscape sources may need cropping to fill a regular grid.",
      "The result is one flattened image; individual photos cannot be moved after export.",
      "A collage intended for print needs enough output pixels for the chosen paper size.",
    ],
    faqs: [
      { question: "How many photos make a good collage?", answer: "Use the smallest number that tells the story. Four to nine images often remain readable on a phone; larger sets work better for high-resolution documents or prints." },
      { question: "Why is part of a photo cropped?", answer: "A fixed grid cell and the source photo may have different aspect ratios. The image must either be cropped to fill the cell or fitted with empty space. Pre-crop important photos when composition matters." },
      { question: "Can I rearrange the images?", answer: "The selected order determines the generated arrangement. Choose or reorder files before creating the final collage, then check that the visual sequence makes sense." },
      { question: "What spacing should I use?", answer: "Use narrow, consistent spacing for a connected story and wider spacing when each photo should feel separate. Match the gap colour and corner style to the destination design." },
      { question: "Are the original photos uploaded?", answer: "No. The collage is assembled locally in your browser." },
    ],
  },
  "image/passport-photo": {
    intro:
      "Passport and identity photographs usually require a centred head-and-shoulders composition on a specific sheet layout. This tool helps prepare a clean passport-style crop and can arrange copies for printing, but the issuing authority remains the final source for official size and biometric rules.",
    steps: [
      { title: "Choose a suitable portrait", text: "Use a sharp, recent, front-facing photograph with even lighting and a plain background. Avoid filters, strong shadows, tilted poses, and anything covering the face." },
      { title: "Adjust the framing", text: "Use the zoom and position controls to centre the head and leave balanced space above the hair and below the shoulders." },
      { title: "Choose the sheet option", text: "Select a single output or a printable sheet when you need several physical copies. Confirm that the selected dimensions match the receiving authority's current specification." },
      { title: "Export and verify", text: "Download the prepared image, inspect it at full size, and compare it with the official examples before submitting or printing." },
    ],
    useCases: [
      "Preparing a centred portrait for an online identity application",
      "Arranging multiple passport-style copies on one print sheet",
      "Creating consistent staff, membership, or school ID portraits",
      "Correcting framing before sending a photo to a print service",
    ],
    limits: [
      "Photo dimensions and biometric rules differ by country, document, and issuing authority.",
      "The tool does not certify compliance or guarantee that an application will accept the image.",
      "It does not automatically replace a patterned background or repair uneven lighting.",
      "Home printers can change physical size through scaling, so print at 100% and measure the result.",
    ],
    faqs: [
      { question: "Does this guarantee passport acceptance?", answer: "No. It prepares the crop and layout, but only the issuing authority can decide whether a photo meets current biometric, background, expression, size, and recency rules." },
      { question: "What kind of source photo should I use?", answer: "Use a recent, high-resolution, front-facing portrait with a neutral expression, clear eyes, even light, and a plain background. Follow the specific authority's rules for glasses, head coverings, and clothing." },
      { question: "Why should I check the printed size?", answer: "Browsers and printers can fit a page automatically, changing the physical dimensions. Disable fit-to-page scaling, print at 100%, and measure a copy before using it." },
      { question: "Can this remove my background?", answer: "No. Start with a compliant plain background or edit the background separately before preparing the passport-style layout." },
      { question: "Is my identity photo uploaded?", answer: "No. Framing and export occur locally in your browser." },
    ],
  },
  "image/favicon-generator": {
    intro:
      "A favicon is the small brand mark shown in browser tabs, bookmarks, and shortcuts. This generator turns a source image into a compact square icon with optional padding and corner styling, letting you test whether the design stays recognisable at very small sizes.",
    steps: [
      { title: "Choose a simple source", text: "Use a square logo, symbol, or initial with strong contrast. Fine text and detailed photographs are difficult to recognise at favicon size." },
      { title: "Set padding and shape", text: "Adjust the breathing room around the mark and choose the available square or rounded treatment. Keep the main symbol centred." },
      { title: "Generate the icon", text: "Run the tool to resize and export the artwork as a browser-friendly image. The source remains unchanged." },
      { title: "Test it small", text: "View the result at tab size against light and dark browser themes. Download it only when the silhouette is clear without zooming in." },
    ],
    useCases: [
      "Creating a website tab icon from a logo or monogram",
      "Preparing an icon for bookmarks and browser shortcuts",
      "Testing alternative padding around an existing brand symbol",
      "Making a compact square mark for a web application",
    ],
    limits: [
      "Detailed logos and small lettering become unreadable at 16 or 32 pixels.",
      "A generated image still needs to be referenced correctly in the website metadata or HTML.",
      "Some platforms cache favicons aggressively, so an update may not appear immediately.",
      "This image workflow does not build a multi-size ICO package for legacy software.",
    ],
    faqs: [
      { question: "What makes a good favicon?", answer: "A simple silhouette, high contrast, and very few elements. Use the most recognisable part of a logo rather than trying to fit the complete brand name into a tiny square." },
      { question: "Why does my favicon look blurry?", answer: "The source may contain fine detail or may not scale cleanly to small dimensions. Start with a sharp square image and increase padding so the main mark is not crowded." },
      { question: "How do I add it to my website?", answer: "Upload the generated icon to your site's public files and reference it through the framework's icon metadata or a link element. Clear browser caches when testing replacements." },
      { question: "Should the background be transparent?", answer: "Transparency works well for a standalone symbol, but test it on both light and dark tabs. A controlled solid background can produce more consistent contrast." },
      { question: "Does generation upload my logo?", answer: "No. Resizing and export run locally in the browser." },
    ],
  },
  "image/social-media-resizer": {
    intro:
      "Social platforms display images inside fixed shapes and may crop anything outside their preferred frame. This resizer prepares a focused social-ready crop in your browser, helping keep faces, products, and text inside a safer composition before upload.",
    steps: [
      { title: "Add the original image", text: "Choose the highest-resolution version available. Starting with extra space around the subject gives you more freedom when fitting different social shapes." },
      { title: "Choose the platform preset", text: "Select the destination or aspect ratio and review the resulting frame. Presets are a starting point; platform interfaces and placements can still crop previews differently." },
      { title: "Reposition the focal point", text: "Move the image so important faces, logos, and text remain away from outer edges and common interface overlays." },
      { title: "Export and preview on the platform", text: "Download the resized copy and check it in the platform's own upload preview before publishing." },
    ],
    useCases: [
      "Preparing a square post from a portrait or landscape photo",
      "Keeping a product or face centred inside a social feed crop",
      "Creating consistent campaign images for several posts",
      "Reducing a large camera image before mobile upload",
    ],
    limits: [
      "Platforms can change recommended sizes and may apply different crops in feeds, profiles, and previews.",
      "Text or logos close to an edge can be covered by buttons, captions, or profile overlays.",
      "One exported crop may not suit every placement; stories, feeds, and banners often need separate versions.",
      "The tool prepares dimensions but does not publish the image or inspect platform account settings.",
    ],
    faqs: [
      { question: "Will one image size work everywhere?", answer: "Not perfectly. Different platforms and placements use square, portrait, landscape, and vertical frames. Create separate crops when the composition or message is important." },
      { question: "Why is my text cut off after uploading?", answer: "The platform may display the image in a different preview shape or place interface controls over it. Keep essential text inside a generous central safe area." },
      { question: "Should I resize or crop for social media?", answer: "Use cropping to match the destination shape without distortion, then resize that composition to suitable pixel dimensions. Simply forcing width and height can stretch the image." },
      { question: "Will the platform compress it again?", answer: "Usually yes. Social services commonly re-encode uploaded images. Supplying sensible dimensions and a clean source helps their compression produce a better result." },
      { question: "Is the source image uploaded here?", answer: "No. The social crop is created locally in your browser." },
    ],
  },
  "image/rotate-image": {
    intro:
      "Rotation corrects sideways photos, changes orientation, or turns graphic elements to the angle required by a layout. This tool renders a new rotated copy in the browser, with options designed to preserve the visible image rather than altering the original file.",
    steps: [
      { title: "Choose the image", text: "Add the photo or graphic and confirm which direction it needs to turn." },
      { title: "Select the angle", text: "Choose the rotation angle. Quarter turns are ideal for correcting phone orientation; other supported angles can be used for a deliberate composition." },
      { title: "Check the canvas", text: "Use the expand option when needed so rotated corners remain visible. Without enough canvas space, non-right-angle rotations can crop the outer edges." },
      { title: "Download the rotated copy", text: "Create the result, check orientation and boundaries, and save it while keeping the original unchanged." },
    ],
    useCases: [
      "Correcting a sideways phone or camera photo",
      "Turning a scanned page upright before OCR",
      "Changing a graphic from portrait to landscape orientation",
      "Creating a deliberately angled visual for a design",
    ],
    limits: [
      "Rotation at angles other than 90-degree increments can add empty corners or require cropping.",
      "Re-encoding may change file size and introduce a small quality difference.",
      "Rotation does not fix perspective distortion in a photograph of a document.",
      "Orientation metadata from the source may not be preserved in the exported copy.",
    ],
    faqs: [
      { question: "Why was my image sideways in the first place?", answer: "Many cameras store the sensor pixels in one orientation and add metadata telling software how to display them. Programs that ignore that metadata can show the photo sideways." },
      { question: "Does rotating reduce quality?", answer: "The visual change from a single browser export is normally small. Repeated lossy saves can accumulate artefacts, so rotate from the original whenever possible." },
      { question: "Why are there empty corners?", answer: "A rectangular image rotated by a non-right angle no longer fits the original rectangle. Expanding the canvas preserves the full image but creates uncovered corners." },
      { question: "Can rotation straighten a photographed document?", answer: "It can make the page upright, but it does not correct keystone or perspective distortion. A dedicated perspective correction tool is needed for that." },
      { question: "Is rotation performed locally?", answer: "Yes. The browser renders the rotated copy without uploading the source." },
    ],
  },
  "image/flip-image": {
    intro:
      "Flipping mirrors an image horizontally or vertically. It can correct a reversed selfie, change the direction a subject faces, or create a reflected graphic variation. The browser produces a new mirrored copy without replacing your original.",
    steps: [
      { title: "Add the image", text: "Choose the source and look for text, logos, road signs, or other details that would become reversed." },
      { title: "Choose the flip direction", text: "Use horizontal for a left-to-right mirror and vertical for an upside-down reflection across the horizontal axis." },
      { title: "Inspect the preview", text: "Check faces, composition, lettering, and directional symbols. A visually pleasing mirror may still be factually wrong when text or uniforms are involved." },
      { title: "Export the mirrored version", text: "Download the flipped copy and keep the source available in case you need the original orientation." },
    ],
    useCases: [
      "Correcting a selfie saved with an unwanted mirror effect",
      "Changing which direction a person or object faces in a layout",
      "Creating a symmetrical or reflected design element",
      "Fixing an image scanned from the reverse side of transparent material",
    ],
    limits: [
      "Flipping reverses all visible text, logos, gestures, and directional information.",
      "A mirrored photo may misrepresent clothing, products, locations, or real-world orientation.",
      "The operation does not rotate, crop, or correct perspective.",
      "Re-encoding can slightly change file size or compression quality.",
    ],
    faqs: [
      { question: "What is the difference between flip and rotate?", answer: "A flip mirrors pixels across an axis, while rotation turns the whole image around a centre point. A horizontal flip is not the same as a 180-degree rotation." },
      { question: "Why does text look backward?", answer: "Every pixel is mirrored, including lettering. Use the original orientation when readable text or accurate brand marks must remain correct." },
      { question: "Should I flip a selfie?", answer: "Use whichever orientation you intend, but remember that a mirror view and the camera's normal view are different. Check clothing text and facial asymmetry before publishing." },
      { question: "Can I flip only one part of the image?", answer: "This workflow flips the complete image. Selective mirroring requires a layer-based image editor." },
      { question: "Does the image leave my device?", answer: "No. Mirroring and export happen in the browser." },
    ],
  },
  "image/blur-image": {
    intro:
      "Blur softens detail to create a background effect, reduce distraction, or make selected information less readable. This tool applies a browser-rendered blur with controls for strength and region, producing a new image while retaining the untouched source.",
    steps: [
      { title: "Choose the image", text: "Add the photo and identify whether the full frame or a central area should receive the effect." },
      { title: "Set the blur strength", text: "Increase the radius until the desired detail is softened. Use a light blur for depth and a stronger one for obscuring visual information." },
      { title: "Review at full size", text: "Zoom in and check edges around the blurred area. If privacy is the goal, confirm that names, faces, or numbers cannot be inferred." },
      { title: "Download the blurred copy", text: "Export the result and keep the original privately. Treat the effect as a visual edit, not guaranteed anonymisation." },
    ],
    useCases: [
      "Creating a soft background behind text or a product",
      "Reducing distracting scenery around a central subject",
      "Obscuring non-critical information in a casual screenshot",
      "Making an atmospheric or depth-of-field style variation",
    ],
    limits: [
      "Blur is not secure redaction; some information can remain recognisable or be partially reconstructed.",
      "Sensitive documents should use solid irreversible redaction and be checked before sharing.",
      "Strong blur spreads neighbouring colours and can create halos around boundaries.",
      "The effect is baked into the exported pixels and is not adjustable afterward.",
    ],
    faqs: [
      { question: "Is blur safe for hiding private information?", answer: "Do not rely on blur for high-risk data. Use an opaque redaction that permanently replaces the pixels, flatten the result, and inspect the final file before sharing." },
      { question: "How much blur should I use?", answer: "Use enough to meet the visual goal at the final display size. A value that hides text in a small preview may still reveal it when the full-resolution image is opened." },
      { question: "Can I blur only the background?", answer: "The available region control can create a central or broad effect, but precise subject-aware background separation requires a dedicated masking editor." },
      { question: "Can the blur be undone?", answer: "The tool does not provide a true reversal after export because original pixel detail has been replaced. Keep the untouched source if you may need it later." },
      { question: "Is blurring done online?", answer: "It runs locally inside your browser; the selected image is not sent to the backend." },
    ],
  },
  "image/pixelate-image": {
    intro:
      "Pixelation replaces fine detail with visible blocks, creating a retro effect or making parts of an image harder to recognise. This browser tool lets you control block size and export a new pixelated copy without changing or uploading the original.",
    steps: [
      { title: "Add the image", text: "Choose the photo or graphic and decide whether the effect is decorative or intended to obscure detail." },
      { title: "Set the block size", text: "Increase the pixel block size for a stronger mosaic and reduce it for a finer low-resolution look. Judge the result at its actual delivery size." },
      { title: "Inspect recognisable details", text: "Check faces, text, number plates, and background clues. If privacy matters, do not assume that a visually blocky area is safely anonymised." },
      { title: "Export the result", text: "Download the pixelated copy and retain the clean original in private storage." },
    ],
    useCases: [
      "Creating retro game-style artwork from a photograph",
      "Adding a mosaic treatment to a thumbnail or social graphic",
      "Making a subject less immediately recognisable in a casual image",
      "Turning smooth gradients into an intentional block-based aesthetic",
    ],
    limits: [
      "Pixelation is not secure redaction and may leave enough structure to identify sensitive content.",
      "Small blocks can reveal more detail when the image is enlarged.",
      "Large blocks can destroy outlines, expressions, and text throughout the selected effect area.",
      "The exported effect cannot restore the original pixels, so keep the source file.",
    ],
    faqs: [
      { question: "Is pixelation safe for hiding confidential information?", answer: "Not by itself. For passwords, account numbers, legal records, or other sensitive material, replace the area with a solid opaque redaction and inspect the flattened output." },
      { question: "What block size should I choose?", answer: "Choose it based on the final display size and purpose. Decorative pixel art can use smaller blocks; obscuring a subject needs much larger blocks and still should not be treated as secure anonymisation." },
      { question: "Why can I still recognise the face?", answer: "Humans recognise overall shape, colour, hair, clothing, and context even when facial features are blocky. Crop the subject out or use a proper privacy workflow when identity must be protected." },
      { question: "Does pixelation reduce file size?", answer: "It can make some images easier to compress, but file size is not the purpose and the saving is not guaranteed. Use the compressor or resizer when size is the goal." },
      { question: "Is processing local?", answer: "Yes. The mosaic is rendered and exported inside your browser." },
    ],
  },
  "image/grayscale-image": {
    intro:
      "Grayscale removes colour information and expresses the picture through brightness and contrast. Use this local filter to create a monochrome copy for documents, editorial layouts, print preparation, or a consistent visual style while preserving the original colour image.",
    steps: [
      { title: "Choose the colour image", text: "Add a clear source with enough tonal contrast between the subject and background." },
      { title: "Set intensity and contrast", text: "Control how fully colour is removed and adjust contrast so important shapes remain distinct without crushing shadows or highlights." },
      { title: "Check important details", text: "Look at faces, text, charts, and coloured objects that had similar brightness. Colours that were easy to distinguish may merge in monochrome." },
      { title: "Export the monochrome copy", text: "Download the result and keep the original colour file for future editing or accessibility needs." },
    ],
    useCases: [
      "Creating a consistent monochrome portrait or editorial image",
      "Preparing a visual for black-and-white printing",
      "Reducing colour distraction behind typography",
      "Checking whether a chart or interface still works without colour cues",
    ],
    limits: [
      "Grayscale does not guarantee a smaller file; encoding format and dimensions matter more.",
      "Objects with different colours but similar brightness can become difficult to distinguish.",
      "Removing colour cannot be accurately reversed from the exported copy.",
      "A screen preview cannot exactly predict the tone and contrast of every printer.",
    ],
    faqs: [
      { question: "Is grayscale the same as black and white?", answer: "In everyday use, grayscale means a range from black through grey to white. A strict black-and-white or threshold image uses only two tones and looks much harsher." },
      { question: "Why did two coloured areas merge together?", answer: "They may have different hues but nearly the same brightness. Increase contrast carefully or edit the source so the important elements differ in luminance as well as colour." },
      { question: "Will grayscale make the image smaller?", answer: "Not necessarily. The exported format may still store three colour channels, and file size depends on dimensions, complexity, and compression. Use a compressor for predictable size reduction." },
      { question: "Can I restore the original colours later?", answer: "Not reliably from a grayscale export because the original hue information has been removed. Keep the colour source." },
      { question: "Does the filter upload my photo?", answer: "No. Colour conversion happens locally in the browser." },
    ],
  },
  "image/sepia-image": {
    intro:
      "Sepia gives a photograph a warm brown tonal treatment associated with historical prints. This browser filter combines warmth, intensity, fade, contrast, and optional grain controls so you can build a restrained vintage look without uploading or overwriting the source.",
    steps: [
      { title: "Choose a suitable photograph", text: "Add an image with a clear subject and useful light-to-dark range. Portraits, architecture, and documentary scenes often suit the treatment." },
      { title: "Adjust warmth and intensity", text: "Start with a moderate effect, then balance brown tone and remaining colour. Too much intensity can flatten skin and remove useful separation." },
      { title: "Refine fade and grain", text: "Use fade for softer blacks and grain for texture. Inspect faces and smooth skies at full size so the effect does not become dirty or distracting." },
      { title: "Export a separate copy", text: "Download the styled result and keep the original colour file for other uses." },
    ],
    useCases: [
      "Giving portraits or family photographs a historical mood",
      "Creating consistent vintage imagery for a poster or article",
      "Softening modern colour in architecture and travel images",
      "Producing a warm background image for typography",
    ],
    limits: [
      "Sepia is a visual style, not an authentic restoration of an old photograph.",
      "Strong warmth can distort skin tone, product colour, and factual visual information.",
      "Added grain can increase visible noise and sometimes file size.",
      "The original colours cannot be recovered accurately from the exported sepia copy.",
    ],
    faqs: [
      { question: "What is a sepia filter?", answer: "It remaps colours toward warm brown and cream tones, often with reduced saturation. The look imitates the general character of historical photographic processes rather than reproducing one exactly." },
      { question: "How strong should the effect be?", answer: "Use enough warmth to establish the mood while preserving facial detail, highlight separation, and readable shadows. A subtle treatment normally ages better than maximum intensity." },
      { question: "What does the fade control do?", answer: "Fade lifts deep blacks and lowers contrast, creating a softer print-like appearance. Too much can make the photograph look washed out." },
      { question: "Should I add grain?", answer: "A small amount can support the vintage texture. Check the image at full size because grain that looks pleasant in a thumbnail can become distracting on a large display." },
      { question: "Is the filter applied privately?", answer: "Yes. The browser renders the sepia copy locally." },
    ],
  },
  "image/round-image-corners": {
    intro:
      "Rounded corners soften cards, avatars, product tiles, and interface imagery without requiring CSS at the destination. This tool cuts transparent curved corners into an exported image and offers controls for radius and border treatment in the browser.",
    steps: [
      { title: "Add the image", text: "Choose the finished image at the dimensions you plan to use. Rounding is normally one of the last visual edits." },
      { title: "Choose the radius", text: "Use a small radius for subtle softening or a larger value for pill-like and circular shapes. Check that important edge content remains inside the curve." },
      { title: "Review transparency and border", text: "Adjust the optional border and inspect the corners against both light and dark backgrounds." },
      { title: "Export with transparency", text: "Download the result in a format that preserves transparent corners, and verify that the destination does not replace transparency with an unwanted colour." },
    ],
    useCases: [
      "Preparing product or profile images for a card-based interface",
      "Creating a circular or softly rounded avatar from a square source",
      "Exporting rounded artwork for presentation software without CSS",
      "Applying one consistent corner style to brand assets",
    ],
    limits: [
      "Transparent corners require a format such as PNG or WebP; JPG cannot preserve them.",
      "A large radius can cut into logos, text, and subjects placed close to the edge.",
      "The rounding is baked into the file and cannot adapt to different container sizes later.",
      "For websites, CSS border-radius may be more flexible when you control the page code.",
    ],
    faqs: [
      { question: "Which format keeps rounded transparent corners?", answer: "PNG and WebP can preserve transparent pixels. JPG fills every pixel and will replace transparent corners with an opaque background." },
      { question: "How do I make a circle?", answer: "Start with a square image and use a radius equal to roughly half its width. Check that the main subject is centred and not clipped." },
      { question: "Should I round the file or use CSS?", answer: "Use CSS for responsive website components you control, because the radius can change with layout. Export rounded pixels when the destination cannot apply styling, such as slides or uploaded profile assets." },
      { question: "Why are the corners showing a solid colour?", answer: "The viewer or destination may not support transparency, or the file may have been converted to JPG. Test a PNG or WebP result on the intended background." },
      { question: "Does rounding upload the image?", answer: "No. Clipping, border rendering, and export happen in the browser." },
    ],
  },
  "image/image-upscaler": {
    intro:
      "Upscaling creates a larger pixel canvas from a smaller image and applies resampling, sharpening, and denoise controls to make the enlargement more usable. It can improve presentation size, but it cannot recover genuine detail that the original camera or file never captured.",
    steps: [
      { title: "Choose the best source", text: "Use the largest, least-compressed version available. Avoid screenshots of an image when the original file exists." },
      { title: "Select the scale", text: "Choose the enlargement factor and confirm the resulting width and height. Doubling both dimensions creates four times as many pixels." },
      { title: "Balance sharpen and denoise", text: "Use sharpening to clarify edges and denoise to reduce compression texture. Excess sharpening creates bright halos; excess denoise removes real texture." },
      { title: "Inspect at 100 percent", text: "View faces, text, hair, and diagonal lines at actual pixels before downloading the enlarged copy." },
    ],
    useCases: [
      "Making a small web image more suitable for a presentation",
      "Preparing a modest enlargement before adding labels or annotations",
      "Improving the working size of simple icons and graphics",
      "Creating a larger reference copy when the original cannot be recovered",
    ],
    limits: [
      "Upscaling estimates new pixels and does not reveal authentic hidden detail.",
      "Text and faces in very small sources can remain soft or develop artificial edges.",
      "Larger dimensions increase memory use and often increase the exported file size substantially.",
      "This browser workflow is a resampling enhancement, not a generative reconstruction model.",
    ],
    faqs: [
      { question: "Can upscaling make a blurry photo sharp?", answer: "It can improve edge presentation and reduce some visible roughness, but it cannot recreate focus or fine detail that was never captured. Strong sharpening may only make blur boundaries harsher." },
      { question: "What does 2x upscaling mean?", answer: "It doubles the width and doubles the height. That produces four times the total pixel count, so memory and file size can rise quickly." },
      { question: "How much sharpening should I use?", answer: "Increase it gradually while viewing the result at 100 percent. Stop when edges become clearer; back off if you see bright outlines, crunchy skin, or exaggerated noise." },
      { question: "Is this AI upscaling?", answer: "It uses browser-based resampling and enhancement controls. It does not generate new semantic detail in the way a large machine-learning reconstruction model might." },
      { question: "Is the source uploaded for enlargement?", answer: "No. Resampling and export run locally on your device." },
    ],
  },
  "image/image-color-picker": {
    intro:
      "The Image Color Picker reads exact pixel colours from a picture and builds a reusable palette from representative points. It is useful for design matching, accessibility checks, branding references, and identifying colours without uploading the source image.",
    steps: [
      { title: "Add the reference image", text: "Choose the screenshot, logo, photograph, or graphic whose colours you want to inspect." },
      { title: "Pick a point", text: "Move over the image and select the precise pixel or region of interest. Zoom or use a larger source when neighbouring pixels vary significantly." },
      { title: "Copy the colour value", text: "Use the displayed hexadecimal value and coordinates in your design tool or stylesheet. Sample both highlights and shadows when matching a real object." },
      { title: "Review the palette", text: "Compare the generated swatches and choose colours that represent the image rather than treating every isolated pixel as a brand colour." },
    ],
    useCases: [
      "Matching a website accent to an existing logo or illustration",
      "Finding the colour of an interface element in a screenshot",
      "Building a starting palette from a photograph or mood board",
      "Checking foreground and background colours before a contrast test",
    ],
    limits: [
      "A single pixel can be affected by antialiasing, compression, noise, reflections, or screen capture scaling.",
      "Displayed colour varies between monitors and colour profiles even when the numeric value is identical.",
      "The generated palette is a sample, not a guarantee of the most visually dominant or accessible colours.",
      "A colour value alone does not confirm readable contrast; test the actual foreground and background pair.",
    ],
    faqs: [
      { question: "What does a hex colour value mean?", answer: "Hexadecimal notation records red, green, and blue channel values in a compact form such as #1E37F2. It is widely used in CSS and design applications." },
      { question: "Why do nearby pixels have different values?", answer: "Photographs contain texture and noise, while screenshots use antialiasing to smooth edges. Compression can also create small colour variations. Sample a representative interior area rather than an edge." },
      { question: "Can I use the picked colour for accessible text?", answer: "Use it as one input, then run a contrast check against the exact background colour. Accessibility depends on the pair, text size, and applicable standard, not one colour alone." },
      { question: "Why does the colour look different on another screen?", answer: "Displays have different calibration, brightness, gamut, and colour-management behaviour. Numeric values remain the same, but physical appearance can vary." },
      { question: "Is the reference image uploaded?", answer: "No. Pixel inspection and palette sampling occur in your browser." },
    ],
  },
};

export function getToolGuide(category: string, slug: string): ToolGuide | undefined {
  return toolGuides[`${category}/${slug}`];
}
