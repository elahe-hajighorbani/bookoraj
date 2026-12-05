const STEPS = [
  { title: "پیدا کردن کتاب", text: "کتاب موردنظرت را میان آگهی‌های موجود جست‌وجو کن." },
  { title: "ارسال درخواست", text: "برای تبادل، اهدا یا امانت کتاب درخواست بفرست." },
  { title: "هماهنگی و تحویل حضوری", text: "با صاحب کتاب هماهنگ کن و کتاب را به‌صورت حضوری تحویل بگیر." },
];

export default function HowItWorks() {
  return (
    <section className="hp-section" id="how" aria-labelledby="hp-how-title">
      <div className="container">
        <div className="hp-heading hp-heading-center">
          <h2 id="hp-how-title">شروع یک تجربه تازه با کتاب‌ها</h2>
        </div>
        <ol className="hp-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className="hp-step">
              <span className="hp-step-num" aria-hidden="true">
                {(i + 1).toLocaleString("fa-IR")}
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
