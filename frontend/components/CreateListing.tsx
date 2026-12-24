
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import {
  BarcodeFormat,
  DecodeHintType,
} from "@zxing/library";

import SiteHeader from "@/components/SiteHeader";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

import {
  CONDITIONS,
  CONDITION_LABELS,
  LISTING_TYPES,
  LISTING_TYPE_LABELS,
  createListing,
  uploadListingImages,
  type BookCondition,
  type ListingType,
} from "@/lib/listings";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function toEnglishDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

const field =
  "w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm outline-none focus:border-black/40";

const label = "mb-1 block text-sm";
const imageAccept = "image/jpeg,image/png,image/webp";

function validateImage(file: File): boolean {
  return (
    ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
    file.size > 0 &&
    file.size <= 5 * 1024 * 1024
  );
}

function isValidIsbn13(isbn: string): boolean {
  if (!/^97[89]\d{10}$/.test(isbn)) return false;

  const sum = isbn
    .split("")
    .slice(0, 12)
    .reduce((total, digit, index) => {
      return total + Number(digit) * (index % 2 === 0 ? 1 : 3);
    }, 0);

  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === Number(isbn[12]);
}

type BookInfo = {
  title?: string;
  authors?: string[];
  publisher?: string;
  publishedDate?: string;
};

type SearchSource = {
  name: string;
  search: (isbn: string) => Promise<BookInfo | null>;
};

function normalizeIsbn(value: string): string {
  return toEnglishDigits(value).replace(/[^0-9]/g, "");
}

function extractYear(date?: string): string {
  if (!date) return "";
  const match = date.match(/\b(1[0-9]{3}|20[0-9]{2}|2100)\b/);
  return match?.[0] ?? "";
}

function hasBookInfo(book: BookInfo | null): boolean {
  return Boolean(book?.title?.trim());
}

async function searchGoogleBooks(isbn: string): Promise<BookInfo | null> {
  const response = await fetch(
    `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}&maxResults=10`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    throw new Error(`Google Books HTTP ${response.status}`);
  }

  const data = await response.json();

  for (const item of data.items ?? []) {
    const info = item.volumeInfo;
    if (!info?.title) continue;

    const identifiers: string[] = (
      info.industryIdentifiers ?? []
    ).map((item: { identifier?: string }) =>
      normalizeIsbn(item.identifier ?? ""),
    );

    if (!identifiers.includes(isbn)) continue;

    return {
      title: info.title,
      authors: info.authors,
      publisher: info.publisher,
      publishedDate: info.publishedDate,
    };
  }

  return null;
}

async function searchOpenLibrary(isbn: string): Promise<BookInfo | null> {
  const response = await fetch(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    throw new Error(`Open Library HTTP ${response.status}`);
  }

  const data = await response.json();
  const book = data[`ISBN:${isbn}`];

  if (!book?.title) return null;

  return {
    title: book.title,
    authors: book.authors?.map(
      (author: { name: string }) => author.name,
    ),
    publisher: book.publishers?.[0]?.name,
    publishedDate: book.publish_date,
  };
}

async function searchOpenLibraryCatalog(
  isbn: string,
): Promise<BookInfo | null> {
  const response = await fetch(
    `https://openlibrary.org/search.json?isbn=${encodeURIComponent(isbn)}&limit=10`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    throw new Error(`Open Library Catalog HTTP ${response.status}`);
  }

  const data = await response.json();

  for (const book of data.docs ?? []) {
    const identifiers: string[] = (book.isbn ?? []).map(
      (value: string) => normalizeIsbn(value),
    );

    if (!identifiers.includes(isbn) || !book.title) continue;

    return {
      title: book.title,
      authors: book.author_name,
      publisher: book.publisher?.[0],
      publishedDate: book.first_publish_year
        ? String(book.first_publish_year)
        : undefined,
    };
  }

  return null;
}

const BOOK_SEARCH_SOURCES: SearchSource[] = [
  { name: "Google Books", search: searchGoogleBooks },
  { name: "Open Library", search: searchOpenLibrary },
  { name: "Open Library Catalog", search: searchOpenLibraryCatalog },
];

export default function CreateListing() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [isbn, setIsbn] = useState("");
  const [publisher, setPublisher] = useState("");
  const [year, setYear] = useState("");
  const [description, setDescription] = useState("");

  const [listingType, setListingType] =
    useState<ListingType>("exchange");

  const [condition, setCondition] =
    useState<BookCondition>("good");

  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [pageImages, setPageImages] = useState<File[]>([]);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMessage, setLookupMessage] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scannerControlsRef = useRef<{ stop: () => void } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookupBook = useCallback(async (isbnValue: string) => {
    const normalizedIsbn = normalizeIsbn(isbnValue);

    if (!isValidIsbn13(normalizedIsbn)) {
      setLookupMessage("شماره شابک معتبر نیست.");
      return;
    }

    setLookupLoading(true);
    setLookupMessage("در حال جست‌وجوی اطلاعات کتاب در منابع مختلف...");

    let hadServiceError = false;
    let foundBook: BookInfo | null = null;

    try {
      for (const source of BOOK_SEARCH_SOURCES) {
        try {
          const result = await source.search(normalizedIsbn);
          console.log(`نتیجه ${source.name}:`, result);

          if (hasBookInfo(result)) {
            foundBook = result;
            break;
          }
        } catch (searchError) {
          hadServiceError = true;
          console.error(`خطا در ${source.name}:`, searchError);
        }
      }

      if (!hasBookInfo(foundBook)) {
        setLookupMessage(
          hadServiceError
            ? "برخی منابع جست‌وجو در دسترس نبودند و کتاب پیدا نشد. مشخصات را دستی وارد کنید."
            : "کتابی با این شابک پیدا نشد. مشخصات را دستی وارد کنید.",
        );
        return;
      }

      if (!foundBook) return;

      setTitle(foundBook.title ?? "");
      setAuthor(foundBook.authors?.join("، ") ?? "");
      setPublisher(foundBook.publisher ?? "");
      setYear(extractYear(foundBook.publishedDate));

      setLookupMessage(
        "اطلاعات کتاب دریافت شد. فیلدهای ناقص را تکمیل و مشخصات را بررسی کنید.",
      );
    } catch (lookupError) {
      console.error("خطای غیرمنتظره در جست‌وجوی کتاب:", lookupError);
      setLookupMessage(
        "در دریافت اطلاعات کتاب مشکلی رخ داد. مشخصات را دستی وارد کنید.",
      );
    } finally {
      setLookupLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!scannerOpen) return;

    
    const videoElement = videoRef.current;

    if (videoElement === null) {
      return;
    }

    const targetVideo: HTMLVideoElement = videoElement;

    let active = true;
    let scanned = false;

    const hints = new Map<DecodeHintType, unknown>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]);
    hints.set(DecodeHintType.TRY_HARDER, true);

    const reader = new BrowserMultiFormatReader(hints);

    async function startScanner() {
      try {
        const controls = await reader.decodeFromConstraints(
          {
            audio: false,
            video: {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          targetVideo,
          (result) => {
            if (!active || !result || scanned) return;

            const value = normalizeIsbn(result.getText());
            if (!isValidIsbn13(value)) return;

            scanned = true;
            active = false;

            controlsStop();
            setIsbn(value);
            setScannerError(null);
            setScannerOpen(false);

            void lookupBook(value);
          },
        );

        if (!active) {
          controls.stop();
          return;
        }

        scannerControlsRef.current = controls;
      } catch (scannerStartError) {
        console.error("خطای راه‌اندازی دوربین:", scannerStartError);

        if (active) {
          setScannerError(
            "دسترسی به دوربین ممکن نیست. مجوز دوربین و اتصال امن HTTPS را بررسی کنید.",
          );
          setScannerOpen(false);
        }
      }
    }

    function controlsStop() {
      scannerControlsRef.current?.stop();
      scannerControlsRef.current = null;
    }

    void startScanner();

    return () => {
      active = false;
      controlsStop();
    };
  }, [scannerOpen, lookupBook]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitting) return;

    setError(null);

    if (lookupLoading) {
      setError("لطفاً تا پایان دریافت اطلاعات کتاب صبر کنید.");
      return;
    }

    if (!coverImage) {
      setError("انتخاب تصویر جلد کتاب الزامی است.");
      return;
    }

    if (pageImages.length !== 2) {
      setError("باید دقیقاً دو تصویر از صفحات داخلی انتخاب کنید.");
      return;
    }

    const selectedImages = [coverImage, ...pageImages];

    if (selectedImages.some((file) => !validateImage(file))) {
      setError(
        "فرمت تصاویر باید JPEG، PNG یا WEBP باشد و حجم هر تصویر حداکثر ۵ مگابایت باشد.",
      );
      return;
    }

    const cleanTitle = title.trim();
    const cleanAuthor = author.trim();
    const cleanPublisher = publisher.trim();
    const cleanIsbn = normalizeIsbn(isbn);
    const yearText = toEnglishDigits(year.trim());

    if (cleanTitle.length < 2) {
      setError("عنوان کتاب باید حداقل ۲ نویسه باشد.");
      return;
    }

    if (!cleanAuthor || !cleanPublisher || !cleanIsbn || !yearText) {
      setError("لطفاً اطلاعات ناقص کتاب را تکمیل کنید.");
      return;
    }

    if (!isValidIsbn13(cleanIsbn)) {
      setError("شماره شابک باید یک ISBN-13 معتبر باشد.");
      return;
    }

    const publicationYear = Number(yearText);

    if (
      !/^\d+$/.test(yearText) ||
      !Number.isInteger(publicationYear) ||
      publicationYear < 1 ||
      publicationYear > 2100
    ) {
      setError("سال انتشار باید عددی بین ۱ تا ۲۱۰۰ باشد.");
      return;
    }

    setSubmitting(true);

    try {
      const created = await createListing({
        title: cleanTitle,
        author: cleanAuthor,
        isbn: cleanIsbn,
        publisher: cleanPublisher,
        publication_year: publicationYear,
        description: description.trim() || null,
        listing_type: listingType,
        condition,
      });

      try {
        await uploadListingImages(
          created.id,
          coverImage,
          pageImages,
        );
      } catch (imageError) {
        console.error("خطا در آپلود تصاویر:", imageError);

        router.replace(
          `/books/${created.id}?imageUploadFailed=1`,
        );
        return;
      }

      router.replace(`/books/${created.id}`);
    } catch (err) {
      console.error("خطای ثبت آگهی:", err);

      const paymentRequired =
        err instanceof ApiError &&
        (
          err.status === 402 ||
          (
            typeof err.detail === "object" &&
            err.detail !== null &&
            "code" in err.detail &&
            err.detail.code === "PAYMENT_REQUIRED"
          )
        );

      if (paymentRequired) {
        router.push("/payments/listing-slot");
        return;
      }

      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "خطایی رخ داد. دوباره تلاش کنید.",
      );

      setSubmitting(false);
    }
  }

  return (
    <main>
      <SiteHeader />

      <section className="py-10">
        <div className="container max-w-2xl">
          <Link
            href="/books"
            className="mb-8 inline-block text-sm text-[var(--purple)]"
          >
            → بازگشت به فهرست کتاب‌ها
          </Link>

          <h1 className="mb-6 text-3xl font-black">
            ثبت آگهی کتاب
          </h1>

          {authLoading && (
            <div
              className="h-64 animate-pulse rounded-2xl bg-black/5"
              aria-busy="true"
            />
          )}

          {!authLoading && !user && (
            <div className="space-y-3 rounded-2xl bg-white p-5">
              <p className="text-sm">
                برای ثبت آگهی ابتدا وارد حساب خود شوید.
              </p>

              <Link
                href="/login"
                className="header-button inline-block"
              >
                ورود یا ثبت‌نام
              </Link>
            </div>
          )}

          {user && (
            <form
              onSubmit={onSubmit}
              className="space-y-5 rounded-2xl bg-white p-6"
            >
              <div className="rounded-xl border border-[var(--purple)]/20 bg-[var(--purple)]/5 p-4">
                <h2 className="font-bold">
                  ثبت خودکار اطلاعات کتاب
                </h2>

                <p className="mt-2 text-sm text-[var(--muted)]">
                  بارکد پشت کتاب را اسکن کنید تا اطلاعات آن به‌صورت
                  خودکار دریافت شود.
                </p>

                <button
                  type="button"
                  disabled={lookupLoading || submitting}
                  onClick={() => {
                    if (scannerOpen) {
                      setScannerOpen(false);
                      return;
                    }

                    setScannerError(null);
                    setLookupMessage(null);
                    setScannerOpen(true);
                  }}
                  className="mt-3 rounded-xl bg-[var(--purple)] px-4 py-3 text-sm text-white disabled:opacity-50"
                >
                  {scannerOpen ? "بستن اسکنر" : "اسکن بارکد کتاب"}
                </button>

                {scannerOpen && (
                  <div className="mt-4 space-y-3">
                    <video
                      ref={videoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full rounded-xl bg-black"
                    />

                    <p className="text-xs text-[var(--muted)]">
                      بارکد پشت کتاب را کامل در مرکز تصویر قرار دهید.
                      دوربین را ثابت نگه دارید و نور کافی فراهم کنید.
                    </p>
                  </div>
                )}

                {scannerError && (
                  <p role="alert" className="mt-3 text-sm text-red-600">
                    {scannerError}
                  </p>
                )}

                {lookupLoading && (
                  <p className="mt-3 text-sm text-[var(--purple)]">
                    در حال دریافت اطلاعات کتاب...
                  </p>
                )}

                {lookupMessage && !lookupLoading && (
                  <p role="status" className="mt-3 text-sm text-[var(--muted)]">
                    {lookupMessage}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="title" className={label}>
                  عنوان کتاب *
                </label>

                <input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                  required
                  className={field}
                />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="listing-type" className={label}>
                    نوع آگهی *
                  </label>

                  <select
                    id="listing-type"
                    value={listingType}
                    onChange={(e) =>
                      setListingType(e.target.value as ListingType)
                    }
                    required
                    className={field}
                  >
                    {LISTING_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {LISTING_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="condition" className={label}>
                    وضعیت کتاب *
                  </label>

                  <select
                    id="condition"
                    value={condition}
                    onChange={(e) =>
                      setCondition(e.target.value as BookCondition)
                    }
                    required
                    className={field}
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {CONDITION_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="author" className={label}>
                    نویسنده *
                  </label>

                  <input
                    id="author"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    maxLength={150}
                    required
                    className={field}
                  />
                </div>

                <div>
                  <label htmlFor="publisher" className={label}>
                    ناشر *
                  </label>

                  <input
                    id="publisher"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    maxLength={150}
                    required
                    className={field}
                  />
                </div>

                <div>
                  <label htmlFor="year" className={label}>
                    سال انتشار *
                  </label>

                  <input
                    id="year"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    inputMode="numeric"
                    maxLength={4}
                    required
                    className={field}
                  />
                </div>

                <div>
                  <label htmlFor="isbn" className={label}>
                    شابک *
                  </label>

                  <input
                    id="isbn"
                    value={isbn}
                    onChange={(e) => setIsbn(e.target.value)}
                    dir="ltr"
                    maxLength={20}
                    required
                    className={field}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="description" className={label}>
                  توضیحات
                </label>

                <textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  className={field}
                />
              </div>

              <div className="space-y-4 rounded-xl border border-black/10 p-4">
                <h2 className="font-bold">تصاویر کتاب</h2>

                <div>
                  <label htmlFor="cover-image" className={label}>
                    تصویر جلد کتاب (دقیقاً یک تصویر) *
                  </label>

                  <input
                    id="cover-image"
                    type="file"
                    accept={imageAccept}
                    required
                    className={field}
                    onChange={(e) =>
                      setCoverImage(e.target.files?.[0] ?? null)
                    }
                  />

                  {coverImage && (
                    <p className="mt-2 text-xs text-green-700">
                      انتخاب شد: {coverImage.name}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="page-images" className={label}>
                    تصاویر صفحات داخلی (دقیقاً دو تصویر) *
                  </label>

                  <input
                    id="page-images"
                    type="file"
                    accept={imageAccept}
                    multiple
                    required
                    className={field}
                    onChange={(e) =>
                      setPageImages(Array.from(e.target.files ?? []))
                    }
                  />

                  <p className="mt-2 text-xs text-[var(--muted)]">
                    دو تصویر انتخاب کنید. هر تصویر حداکثر ۵ مگابایت باشد.
                  </p>

                  {pageImages.length > 0 && (
                    <p className="mt-2 text-xs text-green-700">
                      {pageImages.length} تصویر انتخاب شده است.
                    </p>
                  )}
                </div>
              </div>

              <p className="text-xs text-[var(--muted)]">
                اگر کتابی با همین شابک قبلاً در سامانه ثبت شده باشد،
                همان کتاب برای آگهی شما استفاده می‌شود.
              </p>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || lookupLoading}
                className="header-button disabled:opacity-60"
              >
                {submitting
                  ? "در حال ثبت آگهی و تصاویر…"
                  : "ثبت آگهی"}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
