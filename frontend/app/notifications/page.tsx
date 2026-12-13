
import Notifications from "@/components/Notifications";
import RequireAuth from "@/components/RequireAuth";

export default function NotificationsPage() {
  return (
    <RequireAuth>
      <Notifications />
    </RequireAuth>
  );
}
