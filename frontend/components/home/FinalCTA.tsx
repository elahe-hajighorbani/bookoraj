import Link from "next/link";

export default function FinalCTA() {
  return (
    <section className="hp-cta" aria-labelledby="hp-cta-title">
      <div className="container hp-cta-inner">
        <div>
          <h2 id="hp-cta-title">داستان یک کتاب با تو تمام نمی‌شود</h2>
          <p>کتاب‌هایت را به اشتراک بگذار و بخشی از جریان تازه‌ای برای خواندن و یادگیری باش.</p>
        </div>
        <div className="hp-actions">
          <Link href="/books" className="hp-btn hp-btn-primary">
            همین حالا کتاب پیدا کن
          </Link>
          <Link href="/books/new" className="hp-btn hp-btn-light">
            ثبت آگهی کتاب
          </Link>
        </div>
      </div>
    </section>
  );
}
