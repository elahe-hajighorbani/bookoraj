
import PaidListings from "@/components/PaidListings";
import RequireAuth from "@/components/RequireAuth";

export default function PaidListingsPage() {
  return (
    <RequireAuth>
      <PaidListings />
    </RequireAuth>
  );
}
