
const books = [
  {
    title: "ملت عشق",
    author: "الیف شافاک",
    category: "رمان",
    condition: "در حد نو",
    color: "book-purple",
    symbol: "ع",
  },
  {
    title: "سمفونی مردگان",
    author: "عباس معروفی",
    category: "ادبیات",
    condition: "خوب",
    color: "book-orange",
    symbol: "م",
  },
  {
    title: "کیمیاگر",
    author: "پائولو کوئیلو",
    category: "داستان",
    condition: "نو",
    color: "book-green",
    symbol: "ک",
  },
  {
    title: "انسان در جستجوی معنا",
    author: "ویکتور فرانکل",
    category: "روان‌شناسی",
    condition: "در حد نو",
    color: "book-blue",
    symbol: "ا",
  },
];

const features = [
  {
    number: "01",
    icon: "↗",
    title: "تبادل کتاب",
    description: "کتاب‌هایی که خوانده‌ای را با کتاب‌های تازه عوض کن و تجربه‌های جدیدی به دست بیاور.",
  },
  {
    number: "02",
    icon: "♡",
    title: "اهدای کتاب",
    description: "کتاب‌های اضافه‌ات را به کسانی بسپار که مشتاق خواندنشان هستند.",
  },
  {
    number: "03",
    icon: "↔",
    title: "امانت کتاب",
    description: "بدون نیاز به خرید، کتاب موردعلاقه‌ات را برای مدتی امانت بگیر.",
  },
];

export default function Home() {
  return (
    <main>
      <header className="site-header">
        <div className="container header-inner">
          <a href="#" className="brand">
            <span className="brand-icon">ب</span>
            <span>بوکوراژ</span>
          </a>

          <nav className="main-nav">
            <a href="#books">کتاب‌ها</a>
            <a href="#features">روش کار</a>
            <a href="#about">درباره ما</a>
          </nav>

          <a href="#books" className="header-button">
            شروع گشت‌وگذار <span>←</span>
          </a>
        </div>
      </header>

      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="eyebrow-dot" />
              دنیایی تازه در دنیای کتاب‌ها
            </div>

            <h1>
              کتاب‌هایت را
              <br />
              به <span>داستان‌های</span>
              <br />
              تازه تبدیل کن.
            </h1>

            <p className="hero-description">
              هر کتاب، شروع یک ماجرای تازه است.
              کتاب‌هایت را با دیگران به اشتراک بگذار،
              کتاب جدید پیدا کن و اجازه بده داستان‌ها ادامه پیدا کنند.
            </p>

            <div className="hero-actions">
              <a href="#books" className="primary-button">
                کشف کتاب‌ها <span>←</span>
              </a>
              <a href="#features" className="text-button">
                چطور کار می‌کند؟
              </a>
            </div>

            <div className="hero-note">
              <div className="avatar-stack">
                <span>ک</span>
                <span>م</span>
                <span>ن</span>
              </div>
              <p>
                <strong>کتاب‌ها را به گردش دربیاور</strong>
                <br />
                تجربه‌ای متفاوت از کتاب‌خوانی
              </p>
            </div>
          </div>

          <div className="hero-art">
            <div className="hero-circle" />
            <div className="hero-sparkle sparkle-one">✳</div>
            <div className="hero-sparkle sparkle-two">✦</div>

            <div className="hero-book book-back">
              <span>THE ART OF</span>
              <strong>READING</strong>
              <small>Every page is a new beginning</small>
            </div>

            <div className="hero-book book-front">
              <span className="cover-mark">ب</span>
              <strong>داستان‌های<br />ناگفته</strong>
              <small>هر کتاب، یک جهان تازه</small>
              <div className="cover-line" />
            </div>

            <div className="floating-card floating-card-top">
              <span className="floating-icon mint-icon">↗</span>
              <div>
                <strong>یک کتاب تازه!</strong>
                <small>در انتظار خواننده بعدی</small>
              </div>
            </div>

            <div className="floating-card floating-card-bottom">
              <span className="floating-icon purple-icon">♡</span>
              <div>
                <strong>داستانت را به اشتراک بگذار</strong>
                <small>کتاب‌ها برای خوانده شدن‌اند</small>
              </div>
            </div>

            <span className="art-caption">A WORLD OF STORIES</span>
          </div>
        </div>

        <div className="hero-bottom container">
          <span>بیشتر از یک کتابخانه</span>
          <span className="bottom-line" />
          <span>یک جامعه از کتاب‌دوستان</span>
        </div>
      </section>

      <section className="books-section" id="books">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="section-label">انتخاب کتاب بعدی تو</span>
              <h2>شاید داستان بعدی، <span>اینجا باشد.</span></h2>
            </div>
            <a href="#books" className="view-all">
              مشاهده همه کتاب‌ها <span>←</span>
            </a>
          </div>

          <div className="books-grid">
            {books.map((book, index) => (
              <article className="book-card" key={book.title}>
                <div className={`book-cover ${book.color}`}>
                  <span className="book-index">0{index + 1}</span>
                  <span className="book-symbol">{book.symbol}</span>
                  <span className="book-cover-title">{book.title}</span>
                  <span className="book-cover-author">{book.author}</span>
                  <span className="book-decoration">✳</span>
                </div>

                <div className="book-info">
                  <div>
                    <h3>{book.title}</h3>
                    <p>{book.author}</p>
                  </div>
                  <span className="condition-tag">{book.condition}</span>
                </div>

                <div className="book-card-bottom">
                  <span>{book.category}</span>
                  <span className="book-arrow">↗</span>
                </div>
              </article>
            ))}
          </div>

          <div className="books-note">
            <span>✳</span>
            هر کتابی که می‌بینی، می‌تواند آغاز یک آشنایی تازه باشد.
          </div>
        </div>
      </section>

      <section className="features-section" id="features">
        <div className="container features-layout">
          <div className="features-intro">
            <span className="section-label">کتاب‌ها را زنده نگه داریم</span>
            <h2>
              یک کتاب،
              <br />
              <span>چندین زندگی.</span>
            </h2>
            <p>
              در بوکوراژ، کتاب‌ها بعد از خوانده شدن کنار گذاشته نمی‌شوند.
              آن‌ها فرصت پیدا می‌کنند به دست خواننده‌های تازه برسند.
            </p>
            <a href="#about" className="dark-button">
              بیشتر درباره بوکوراژ <span>←</span>
            </a>
          </div>

          <div className="features-list">
            {features.map((feature) => (
              <article className="feature-item" key={feature.number}>
                <span className="feature-number">{feature.number}</span>
                <div className="feature-icon">{feature.icon}</div>
                <div className="feature-text">
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </div>
                <span className="feature-arrow">↗</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="quote-section" id="about">
        <div className="container quote-card">
          <div className="quote-decoration">“</div>
          <div className="quote-content">
            <span className="section-label">فلسفه بوکوراژ</span>
            <h2>
              بعضی داستان‌ها
              <br />
              <span>نباید فقط یک بار خوانده شوند.</span>
            </h2>
            <p>
              ما باور داریم ارزش یک کتاب، به تعداد دفعاتی است که
              خوانده می‌شود و به آدم‌هایی که با آن ارتباط برقرار می‌کنند.
            </p>
          </div>
          <div className="quote-visual">
            <div className="quote-book quote-book-one">BOOK<br />SHARING</div>
            <div className="quote-book quote-book-two">READ<br />AGAIN</div>
            <span className="quote-star">✳</span>
          </div>
        </div>
      </section>

      <section className="final-cta">
        <div className="container cta-inner">
          <div>
            <span className="section-label">داستان تو از اینجا شروع می‌شود</span>
            <h2>آماده‌ای کتاب بعدی‌ات را پیدا کنی؟</h2>
          </div>
          <a href="#books" className="primary-button">
            بزن بریم! <span>←</span>
          </a>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container footer-inner">
          <a href="#" className="brand footer-brand">
            <span className="brand-icon">ب</span>
            <span>بوکوراژ</span>
          </a>
          <p>کتاب‌ها برای خوانده شدن‌اند، نه برای فراموش شدن.</p>
          <span className="footer-copy">© بوکوراژ</span>
        </div>
      </footer>
    </main>
  );
}
