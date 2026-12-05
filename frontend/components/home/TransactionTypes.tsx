import Link from "next/link";

const TYPES = [
  { key: "exchange", title: "تبادل کتاب", text: "کتاب خودت را با کتابی که می‌خواهی جایگزین کن.", tone: "gold" },
  { key: "donation", title: "اهدای کتاب", text: "به کتاب‌های خوانده‌شده فرصت بده تا به دست خواننده‌ای تازه برسند.", tone: "mint" },
  { key: "loan", title: "امانت کتاب", text: "کتاب موردنیازت را برای مدتی از دیگران به امانت بگیر.", tone: "lavender" },
];

export default function TransactionTypes() {
  return (
    <section className="hp-section hp-section-white" aria-labelledby="hp-types-title">
      <div className="container">
        <div className="hp-heading hp-heading-center">
          <h2 id="hp-types-title">سه راه برای رساندن کتاب به خواننده</h2>
        </div>
        <div className="hp-types">
          {TYPES.map((t) => (
            <Link key={t.key} href={`/books?type=${t.key}`} className={`hp-type hp-type-${t.tone}`}>
              <h3>{t.title}</h3>
              <p>{t.text}</p>
              <span className="hp-link">مشاهده آگهی‌ها ←</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
