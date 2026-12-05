import Link from "next/link";

const TYPES = [
  { title: "تبادل کتاب", text: "کتاب را با کتاب جایگزین کن" },
  { title: "اهدای کتاب", text: "کتاب خوانده‌شده، خواننده‌ی تازه" },
  { title: "امانت کتاب", text: "برای مدتی به امانت بگیر" },
];

export default function HeroSection() {
  return (
    <section className="hp-hero" aria-labelledby="hp-hero-title">
      <div className="container hp-hero-grid">
        <div className="hp-hero-text">
          <span className="hp-eyebrow">تبادل، اهدا و امانت کتاب</span>
          <h1 id="hp-hero-title">کتاب‌ها را دوباره به جریان زندگی برگردان</h1>
          <p>
            کتاب‌هایی که خوانده‌ای، می‌توانند شروع داستان تازه‌ای برای دیگران باشند. کتاب پیدا کن، کتابت را به
            اشتراک بگذار و دنیای خواندن را گسترش بده.
          </p>
          <div className="hp-actions">
            <Link href="/books" className="hp-btn hp-btn-primary">
              مشاهده کتاب‌ها
            </Link>
            <Link href="/books/new" className="hp-btn hp-btn-ghost">
              ثبت کتاب من
            </Link>
          </div>
        </div>

        <div className="hp-hero-visual" aria-hidden="true">
          <div className="hp-hero-blob" />
          <div className="hp-shelf">
            <div className="hp-spine hp-spine-1" />
            <div className="hp-spine hp-spine-2" />
            <div className="hp-spine hp-spine-3" />
            <div className="hp-spine hp-spine-4" />
            <div className="hp-spine hp-spine-5" />
            <div className="hp-book-lean">
              <span>ب</span>
            </div>
          </div>
          {TYPES.map((t, i) => (
            <div key={t.title} className={`hp-float hp-float-${i + 1}`}>
              <strong>{t.title}</strong>
              <small>{t.text}</small>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
