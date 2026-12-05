import { Suspense } from "react";
import BookDetails from "@/components/BookDetails";

export default function BookDetailsPage() {
  return (
    <Suspense
      fallback={
        <main className="container py-20 text-center text-sm">در حال بارگذاری…</main>
      }
    >
      <BookDetails />
    </Suspense>
  );
}
