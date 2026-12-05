import Link from "next/link";
import { CONDITION_LABELS, LISTING_TYPE_LABELS, type Listing } from "@/lib/listings";

const COVER_CLASSES = ["book-purple", "book-orange", "book-green", "book-blue"];

export default function ListingCard({ listing }: { listing: Listing }) {
  const { book, owner } = listing;
  const cover = COVER_CLASSES[listing.id % COVER_CLASSES.length];

  return (
    <article className="book-card">
      <Link href={`/books/${listing.id}`} className="block">
        <div className={`book-cover ${cover}`}>
          <span className="book-symbol">{book.title.charAt(0)}</span>
          <span className="book-cover-title">{book.title}</span>
          {book.author && <span className="book-cover-author">{book.author}</span>}
          <span className="book-decoration">✳</span>
        </div>

        <div className="book-info">
          <div>
            <h3>{book.title}</h3>
            <p>{book.author ?? "نویسنده نامشخص"}</p>
          </div>
          <span className="condition-tag">{CONDITION_LABELS[listing.condition]}</span>
        </div>

        <div className="book-card-bottom">
          <span>{owner.full_name}</span>
          <span>{LISTING_TYPE_LABELS[listing.listing_type]}</span>
        </div>
      </Link>
    </article>
  );
}
