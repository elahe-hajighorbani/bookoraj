const FEATURES = [
  "دسترسی به کتاب‌های متنوع",
  "امکان تبادل، اهدا و امانت",
  "ارتباط مستقیم میان کاربران",
  "امکان مشاهده جزئیات و وضعیت کتاب",
  "مدیریت آگهی‌ها و درخواست‌ها",
  "تجربه ساده و فارسی",
];

export default function PlatformFeatures() {
  return (
    <section className="hp-section" id="about" aria-labelledby="hp-why-title">
      <div className="container hp-why">
        <div className="hp-heading">
          <h2 id="hp-why-title">چرا بوکوراژ؟</h2>
          <p>
            بوکوراژ جایی برای پیدا کردن کتاب‌های دست‌دوم و به اشتراک گذاشتن کتاب‌های خودت است؛ از رمان تا کتاب
            درسی. هماهنگی و تحویل کتاب مستقیم و حضوری میان خود کاربران انجام می‌شود.
          </p>
        </div>
        <ul className="hp-features">
          {FEATURES.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
