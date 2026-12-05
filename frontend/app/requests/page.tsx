import MyRequests from "@/components/MyRequests";
import RequireAuth from "@/components/RequireAuth";

export default function RequestsPage() {
  return (
    <RequireAuth>
      <MyRequests />
    </RequireAuth>
  );
}
