import Link from "next/link";

const YEAR = new Date().getFullYear().toLocaleString("fa-IR", { useGrouping: false });

export default function SiteFooter() {
  return (
    <footer className="hp-footer">
      <div className="container hp-footer-inner">
        <div>
          <Link href="/" className="brand">
            <span className="brand-icon">ب</span>
            <span>بوکوراژ</span>
          </Link>
          <p>پلتفرمی برای تبادل، اهدا و امانت کتاب میان کتاب‌دوستان.</p>
        </div>
        <nav aria-label="پیوندهای پایین صفحه">
          <Link href="/books">کتاب‌ها</Link>
          <Link href="/#how">نحوه کار</Link>
          <Link href="/#about">درباره بوکوراژ</Link>
        </nav>
      </div>
      <div className="container hp-copy">© {YEAR} بوکوراژ. همه حقوق محفوظ است.</div>
    </footer>
  );
}
