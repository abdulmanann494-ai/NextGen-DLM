import { AdminDashboard } from "../../../../AdminDashboard";
export function generateStaticParams() { return [{ id: "draft" }]; }
export default function AdminEditPostPage() { return <AdminDashboard section="posts/edit" />; }
