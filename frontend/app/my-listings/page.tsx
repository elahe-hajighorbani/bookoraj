import MyListings from "@/components/MyListings";
import RequireAuth from "@/components/RequireAuth";

export default function MyListingsPage() {
  return (
    <RequireAuth>
      <MyListings />
    </RequireAuth>
  );
}
