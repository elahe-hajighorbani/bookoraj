import CreateListing from "@/components/CreateListing";
import RequireAuth from "@/components/RequireAuth";

export default function NewListingPage() {
  return (
    <RequireAuth>
      <CreateListing />
    </RequireAuth>
  );
}
