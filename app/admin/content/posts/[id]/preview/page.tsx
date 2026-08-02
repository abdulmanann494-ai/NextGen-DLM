import { AdminDashboard } from "../../../../AdminDashboard";
export function generateStaticParams() { return [{ id: "draft" }]; }
export default function AdminPreviewPostPage() { return <AdminDashboard section="posts/preview" />; }
