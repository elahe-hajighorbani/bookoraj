
"use client";

import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import {
  FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import RequireAuth from "@/components/RequireAuth";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/lib/auth";
import { apiFetchBlob } from "@/lib/api";
import {
  deleteChatMessage,
  editChatMessage,
  getConversation,
  getChatMessages,
  sendChatMessage,
  uploadChatAttachment,
  reportChatMessage,
  type ChatMessage,
  type Conversation,
  type ChatMessageReportReason,
} from "@/lib/chat";
import LocationAgreementPanel from "@/components/LocationAgreementPanel";

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function canDeleteForEveryone(message: ChatMessage) {
  const createdAt = new Date(message.created_at).getTime();
  const elapsed = Date.now() - createdAt;

  return (
    !message.deleted_at &&
    elapsed >= 0 &&
    elapsed <= 15 * 60 * 1000
  );
}

function ChatContent({
  conversationId,
}: {
  conversationId: number;
}) {
  const { user } = useAuth();

  const [conversation, setConversation] =
    useState<Conversation | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [content, setContent] = useState("");

  const [replyingTo, setReplyingTo] =
    useState<ChatMessage | null>(null);

  const [editingMessage, setEditingMessage] =
    useState<ChatMessage | null>(null);

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [recording, setRecording] = useState(false);

  const [reportingMessage, setReportingMessage] =
    useState<ChatMessage | null>(null);

  const [reportReason, setReportReason] =
    useState<ChatMessageReportReason>("spam");

  const [reportDescription, setReportDescription] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState("");

  const bottomRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartRef = useRef(0);

  const attachmentUrlsRef = useRef(new Map<number, string>());
  const [attachmentUrls, setAttachmentUrls] = useState<Map<number, string>>(
    () => new Map(),
  );

  const loadMessages = useCallback(async () => {
    const result = await getChatMessages(conversationId);
    setMessages(result.items);
  }, [conversationId]);

  // دریافت اطلاعات گفت‌وگو و پیام‌ها
  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      try {
        setError(null);

        const [conversationResult, messageResult] =
          await Promise.all([
            getConversation(conversationId),
            getChatMessages(conversationId),
          ]);

        if (!cancelled) {
          setConversation(conversationResult);
          setMessages(messageResult.items);
        }
      } catch {
        if (!cancelled) {
          setError("دریافت اطلاعات گفت‌وگو ممکن نشد.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadPage();

    const interval = window.setInterval(() => {
      void loadMessages().catch(() => undefined);
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [conversationId, loadMessages]);

  // حرکت صفحه به آخرین پیام
  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages]);

  // دریافت فایل‌های پیوست‌شده با احراز هویت
  useEffect(() => {
    let cancelled = false;

    async function loadAttachments() {
      const attachments = messages.flatMap(
        (message) => message.attachments ?? [],
      );

      await Promise.all(
        attachments.map(async (attachment) => {
          if (attachmentUrlsRef.current.has(attachment.id)) {
            return;
          }

          try {
            const blob = await apiFetchBlob(attachment.url);

            if (cancelled) return;

            const objectUrl = URL.createObjectURL(blob);

            attachmentUrlsRef.current.set(attachment.id, objectUrl);
            setAttachmentUrls((current) => {
              const next = new Map(current);
              next.set(attachment.id, objectUrl);
              return next;
            });
          } catch {
            console.error(
              "Could not load chat attachment:",
              attachment.id,
            );
          }
        }),
      );
    }

    void loadAttachments();

    return () => {
      cancelled = true;
    };
  }, [messages]);

  // پاک‌سازی آدرس‌های موقت فایل‌ها و توقف میکروفون
  useEffect(() => {
    const attachmentUrlsToRevoke = attachmentUrlsRef.current;

    return () => {
      attachmentUrlsToRevoke.forEach((url) => {
        URL.revokeObjectURL(url);
      });

      streamRef.current?.getTracks().forEach((track) => {
        track.stop();
      });
    };
  }, []);

  // پاک‌سازی پیش‌نمایش قبلی هنگام تغییر یا خروج از صفحه
  useEffect(() => {
    return () => {
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  function startReply(message: ChatMessage) {
    if (message.deleted_at) return;

    setReplyingTo(message);
    setEditingMessage(null);
    setContent("");
  }

  function startEdit(message: ChatMessage) {
    if (message.deleted_at || message.message_type !== "text") {
      return;
    }

    setEditingMessage(message);
    setReplyingTo(null);
    setContent(message.content ?? "");
  }

  function cancelComposerAction() {
    setReplyingTo(null);
    setEditingMessage(null);
    setContent("");
  }

  // انتخاب عکس؛ هنوز چیزی به سرور ارسال نمی‌شود.
  function handleImageSelect(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError("حجم تصویر نباید بیشتر از ۵ مگابایت باشد.");
      return;
    }

    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setError("فقط تصاویر JPEG، PNG و WEBP مجاز هستند.");
      return;
    }

    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
    setError(null);
  }

  // حذف عکس انتخاب‌شده قبل از ارسال
  function removeSelectedImage() {
    setSelectedImage(null);
    setImagePreview(null);
  }

  // شروع ضبط ویس
  async function startVoiceRecording() {
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        !window.MediaRecorder
      ) {
        setError("ضبط صدا در این مرورگر پشتیبانی نمی‌شود.");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      streamRef.current = stream;

      const supportedMimeType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg",
      ].find((type) => MediaRecorder.isTypeSupported(type));

      const recorder = new MediaRecorder(
        stream,
        supportedMimeType ? { mimeType: supportedMimeType } : undefined,
      );

      recorderRef.current = recorder;
      voiceChunksRef.current = [];
      voiceStartRef.current = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          voiceChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const durationSeconds = Math.max(
          1,
          Math.round((Date.now() - voiceStartRef.current) / 1000),
        );

        const mimeType = (
          recorder.mimeType || "audio/webm"
        )
          .split(";")[0]
          .trim()
          .toLowerCase();

        const blob = new Blob(voiceChunksRef.current, {
          type: mimeType,
        });

        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;

        if (blob.size === 0) {
          setError("فایل صوتی خالی است. دوباره ضبط کنید.");
          return;
        }

        if (durationSeconds > 300) {
          setError("مدت ویس نباید بیشتر از ۵ دقیقه باشد.");
          return;
        }

        const extension = mimeType.includes("ogg") ? "ogg" : "webm";

        const file = new File(
          [blob],
          `voice-${Date.now()}.${extension}`,
          { type: mimeType },
        );

        try {
          setSending(true);
          setError(null);

          const message = await uploadChatAttachment(
            conversationId,
            file,
            "voice",
            replyingTo?.id,
            durationSeconds,
          );

          setMessages((current) => [...current, message]);
          setReplyingTo(null);
        } catch (uploadError) {
          console.error("Voice upload error:", uploadError);

          setError(
            uploadError instanceof Error
              ? uploadError.message
              : "ارسال ویس انجام نشد.",
          );
        } finally {
          setSending(false);
        }
      };

      recorder.start();
      setRecording(true);
      setError(null);
    } catch (recordingError) {
      console.error("Voice recording error:", recordingError);

      setError("دسترسی به میکروفون امکان‌پذیر نیست.");
    }
  }

  // توقف ضبط و ارسال ویس
  function stopVoiceRecording() {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
      setRecording(false);
    }
  }

  // ارسال پیام متنی یا عکس همراه متن
  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const trimmed = content.trim();

    if ((!trimmed && !selectedImage) || sending) {
      return;
    }

    try {
      setSending(true);
      setError(null);

      if (selectedImage) {
        const newMessage = await uploadChatAttachment(
          conversationId,
          selectedImage,
          "image",
          replyingTo?.id,
          undefined,
          trimmed,
        );

        setMessages((current) => [...current, newMessage]);
        setSelectedImage(null);
        setImagePreview(null);
        setReplyingTo(null);
        setContent("");

        return;
      }

      if (editingMessage) {
        const updatedMessage = await editChatMessage(
          conversationId,
          editingMessage.id,
          trimmed,
        );

        setMessages((current) =>
          current.map((message) =>
            message.id === updatedMessage.id
              ? updatedMessage
              : message,
          ),
        );

        setEditingMessage(null);
      } else {
        const newMessage = await sendChatMessage(
          conversationId,
          trimmed,
          replyingTo?.id,
        );

        setMessages((current) => [...current, newMessage]);
        setReplyingTo(null);
      }

      setContent("");
    } catch (submitError) {
      console.error("Chat message submit error:", submitError);

      setError(
        submitError instanceof Error
          ? submitError.message
          : editingMessage
            ? "ویرایش پیام انجام نشد."
            : "پیام ارسال نشد. دوباره تلاش کنید.",
      );
    } finally {
      setSending(false);
    }
  }

  // حذف پیام
  async function handleDelete(
    message: ChatMessage,
    scope: "me" | "everyone",
  ) {
    const confirmation =
      scope === "everyone"
        ? "این پیام برای هر دو نفر حذف شود؟"
        : "این پیام از تاریخچه شما حذف شود؟";

    if (!window.confirm(confirmation)) return;

    try {
      setError(null);

      await deleteChatMessage(
        conversationId,
        message.id,
        scope,
      );

      if (scope === "me") {
        setMessages((current) =>
          current.filter((item) => item.id !== message.id),
        );
      } else {
        setMessages((current) =>
          current.map((item) =>
            item.id === message.id
              ? {
                  ...item,
                  content: null,
                  deleted_at: new Date().toISOString(),
                }
              : item,
          ),
        );
      }

      if (replyingTo?.id === message.id) {
        setReplyingTo(null);
      }

      if (editingMessage?.id === message.id) {
        cancelComposerAction();
      }
    } catch {
      setError(
        "حذف پیام انجام نشد. ممکن است مهلت حذف تمام شده باشد.",
      );
    }
  }

  // ثبت گزارش پیام
  async function handleReportMessage() {
    if (!reportingMessage || reporting) return;

    try {
      setReporting(true);
      setError(null);

      await reportChatMessage(
        conversationId,
        reportingMessage.id,
        reportReason,
        reportDescription,
      );

      setReportingMessage(null);
      setReportDescription("");
      setReportReason("spam");
      setReportSuccess("گزارش پیام با موفقیت ثبت شد.");

      window.setTimeout(() => {
        setReportSuccess("");
      }, 4000);
    } catch (reportError) {
      setError(
        reportError instanceof Error
          ? reportError.message
          : "ثبت گزارش انجام نشد. دوباره تلاش کنید.",
      );
    } finally {
      setReporting(false);
    }
  }

  return (
    <main>
      <SiteHeader />

      <section className="py-8">
        <div className="container max-w-4xl">
          <Link
            href="/chat"
            className="mb-5 inline-block text-sm text-[var(--purple)]"
          >
            → بازگشت به گفت‌وگوها
          </Link>

          {loading && (
            <div className="rounded-2xl bg-white p-8 text-center text-sm">
              در حال دریافت گفت‌وگو…
            </div>
          )}

          {error && !conversation && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 p-4 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {!loading && conversation && (
            <div className="overflow-hidden rounded-2xl bg-white">
              <header className="border-b border-black/5 p-5">
                <h1 className="text-xl font-black">
                  {conversation.other_user.full_name}
                </h1>

                <p className="mt-1 text-xs text-[var(--muted)]">
                  گفت‌وگوی مشترک شما
                </p>
              </header>

              {conversation.listings.length > 0 && (
                <section className="border-b border-black/5 bg-black/[0.02] p-5">
                  <h2 className="mb-3 text-sm font-bold">
                    کتاب‌های مرتبط با این گفت‌وگو
                  </h2>

                  <div className="flex flex-wrap gap-2">
                    {conversation.listings.map((listing) => (
                      <Link
                        key={listing.request_id}
                        href={`/books/${listing.listing_id}`}
                        className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm hover:border-[var(--primary)]"
                      >
                        <span className="font-semibold">
                          {listing.title}
                        </span>

                        {listing.author && (
                          <span className="mr-2 text-xs text-[var(--muted)]">
                            {listing.author}
                          </span>
                        )}
                      </Link>
                    ))}
                  </div>
                </section>
                
              )}

              <section
                className="max-h-[60vh] min-h-80 space-y-3 overflow-y-auto p-5"
                aria-label="پیام‌ها"
                aria-live="polite"
              >
                {messages.length === 0 && (
                  <p className="py-12 text-center text-sm text-[var(--muted)]">
                    هنوز پیامی در این گفت‌وگو وجود ندارد. اولین پیام را ارسال کنید.
                  </p>
                )}

                {messages.map((message) => {
                  const isMine = message.sender_id === user?.id;
                  const isDeleted = Boolean(message.deleted_at);

                  return (
                    <div
                      key={message.id}
                      className={`flex ${
                        isMine ? "justify-start" : "justify-end"
                      }`}
                    >
                      <article
                        className={`max-w-[90%] rounded-2xl px-4 py-3 ${
                          isMine
                            ? "bg-[var(--primary)] text-[var(--foreground)]"
                            : "bg-black/5 text-[var(--foreground)]"
                        }`}
                      >
                        {message.reply_to && (
                          <div className="mb-2 rounded-lg border-r-2 border-[var(--purple)] bg-white/40 px-3 py-2 text-xs">
                            <p className="font-bold">
                              {message.reply_to.sender_name}
                            </p>

                            <p className="mt-1 line-clamp-2 opacity-70">
                              {message.reply_to.deleted_at
                                ? "پیام حذف شده است"
                                : message.reply_to.content ??
                                  "پیام بدون متن"}
                            </p>
                          </div>
                        )}

                        {!isDeleted &&
                          (message.attachments ?? []).map((attachment) => {
                            const url = attachmentUrls.get(attachment.id);

                            if (!url) {
                              return (
                                <p
                                  key={attachment.id}
                                  className="my-2 text-xs opacity-60"
                                >
                                  در حال بارگذاری فایل...
                                </p>
                              );
                            }

                            if (attachment.file_type === "image") {
                              return (
                                <Image
                                  key={attachment.id}
                                  src={url}
                                  alt="تصویر ارسال‌شده در گفت‌وگو"
                                  width={640}
                                  height={480}
                                  unoptimized
                                  className="my-2 h-auto max-h-72 max-w-full rounded-xl object-contain"
                                />
                              );
                            }

                            return (
                              <audio
                                key={attachment.id}
                                src={url}
                                controls
                                preload="metadata"
                                className="my-2 max-w-full"
                              />
                            );
                          })}

                        {(isDeleted || message.content) && (
                          <p
                            className={`whitespace-pre-wrap break-words text-sm leading-7 ${
                              isDeleted ? "italic opacity-60" : ""
                            }`}
                          >
                            {isDeleted
                              ? "این پیام حذف شده است."
                              : message.content}
                          </p>
                        )}

                        <div className="mt-1 flex items-center justify-between gap-4">
                          <p className="text-[10px] opacity-60">
                            {formatTime(message.created_at)}
                            {message.edited_at && " · ویرایش‌شده"}
                          </p>
                        </div>

                        {!isDeleted && (
                          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-black/10 pt-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => startReply(message)}
                              className="underline underline-offset-2"
                            >
                              پاسخ
                            </button>

                            {!isMine && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReportingMessage(message);
                                  setReportReason("spam");
                                  setReportDescription("");
                                  setError(null);
                                }}
                                className="text-red-700 underline underline-offset-2"
                              >
                                گزارش پیام
                              </button>
                            )}

                            {isMine &&
                              message.message_type === "text" && (
                                <button
                                  type="button"
                                  onClick={() => startEdit(message)}
                                  className="underline underline-offset-2"
                                >
                                  ویرایش
                                </button>
                              )}

                            <button
                              type="button"
                              onClick={() =>
                                void handleDelete(message, "me")
                              }
                              className="underline underline-offset-2"
                            >
                              حذف برای من
                            </button>

                            {isMine &&
                              canDeleteForEveryone(message) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleDelete(
                                      message,
                                      "everyone",
                                    )
                                  }
                                  className="font-semibold text-red-700 underline underline-offset-2"
                                >
                                  حذف برای هر دو
                                </button>
                              )}
                          </div>
                        )}
                      </article>
                    </div>
                  );
                })}

                <div ref={bottomRef} />
              </section>

              {error && (
                <p
                  role="alert"
                  className="px-5 pb-2 text-sm text-red-700"
                >
                  {error}
                </p>
              )}

              {reportSuccess && (
                <p
                  role="status"
                  className="mx-5 mb-3 rounded-xl bg-green-50 p-3 text-sm text-green-700"
                >
                  {reportSuccess}
                </p>
              )}

              {reportingMessage && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                  role="presentation"
                >
                  <section
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="report-dialog-title"
                    className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
                  >
                    <h2
                      id="report-dialog-title"
                      className="text-lg font-black"
                    >
                      گزارش پیام
                    </h2>

                    <p className="mt-2 text-sm text-[var(--muted)]">
                      دلیل گزارش این پیام را انتخاب کنید.
                    </p>

                    <div className="mt-4 space-y-3">
                      {(
                        [
                          ["spam", "تبلیغات یا پیام مزاحم"],
                          ["harassment", "توهین یا آزار"],
                          ["inappropriate", "محتوای نامناسب"],
                          ["scam", "کلاهبرداری یا فریب"],
                          ["other", "سایر موارد"],
                        ] as const
                      ).map(([value, label]) => (
                        <label
                          key={value}
                          className="flex cursor-pointer items-center gap-2 text-sm"
                        >
                          <input
                            type="radio"
                            name="report-reason"
                            value={value}
                            checked={reportReason === value}
                            onChange={() => setReportReason(value)}
                          />
                          {label}
                        </label>
                      ))}
                    </div>

                    <label
                      htmlFor="report-description"
                      className="mt-5 block text-sm font-semibold"
                    >
                      توضیحات بیشتر (اختیاری)
                    </label>

                    <textarea
                      id="report-description"
                      value={reportDescription}
                      onChange={(event) =>
                        setReportDescription(event.target.value)
                      }
                      maxLength={1000}
                      rows={3}
                      placeholder="در صورت نیاز توضیح بیشتری بنویسید..."
                      className="mt-2 w-full resize-y rounded-xl border border-black/10 p-3 text-sm outline-none focus:border-[var(--primary)]"
                    />

                    <div className="mt-5 flex gap-3">
                      <button
                        type="button"
                        disabled={reporting}
                        onClick={() => setReportingMessage(null)}
                        className="flex-1 rounded-xl border px-4 py-3 text-sm disabled:opacity-50"
                      >
                        انصراف
                      </button>

                      <button
                        type="button"
                        disabled={reporting}
                        onClick={() => void handleReportMessage()}
                        className="flex-1 rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
                      >
                        {reporting ? "در حال ثبت..." : "ثبت گزارش"}
                      </button>
                    </div>
                  </section>
                </div>
              )}

              <form
                onSubmit={handleSubmit}
                className="border-t border-black/5 p-4"
              >
                {(replyingTo || editingMessage) && (
                  <div className="mb-3 flex items-center justify-between rounded-xl bg-black/[0.04] p-3 text-xs">
                    <div>
                      <p className="font-bold">
                        {editingMessage
                          ? "در حال ویرایش پیام"
                          : `پاسخ به ${replyingTo?.sender_name}`}
                      </p>

                      <p className="mt-1 line-clamp-1 text-[var(--muted)]">
                        {editingMessage
                          ? editingMessage.content
                          : replyingTo?.content}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={cancelComposerAction}
                      className="mr-3 text-red-700"
                    >
                      لغو
                    </button>
                  </div>
                )}

                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageSelect}
                  className="hidden"
                />

                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={
                      sending || recording || Boolean(editingMessage)
                    }
                    onClick={() => imageInputRef.current?.click()}
                    className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50"
                  >
                    🖼️ انتخاب عکس
                  </button>

                  {!recording ? (
                    <button
                      type="button"
                      disabled={sending || Boolean(editingMessage)}
                      onClick={() => void startVoiceRecording()}
                      className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50"
                    >
                      🎤 ضبط ویس
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopVoiceRecording}
                      className="rounded-lg bg-red-600 px-3 py-2 text-sm text-white"
                    >
                      ⏹️ توقف و ارسال ویس
                    </button>
                  )}
                </div>

                {imagePreview && (
                  <div className="mb-3 rounded-xl border border-black/10 p-3">
                    <Image
                      src={imagePreview}
                      alt="پیش‌نمایش تصویر"
                      width={640}
                      height={480}
                      unoptimized
                      className="h-auto max-h-48 rounded-lg object-contain"
                    />

                    <button
                      type="button"
                      onClick={removeSelectedImage}
                      className="mt-2 text-sm text-red-600"
                    >
                      حذف تصویر
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-3">
                  <textarea
                    value={content}
                    onChange={(event) =>
                      setContent(event.target.value)
                    }
                    placeholder={
                      editingMessage
                        ? "متن پیام را ویرایش کنید…"
                        : "پیام خود را بنویسید…"
                    }
                    rows={2}
                    maxLength={selectedImage ? 2000 : 5000}
                    className="min-h-12 flex-1 resize-y rounded-xl border border-black/10 bg-[var(--background)] p-3 text-sm outline-none focus:border-[var(--primary)]"
                    aria-label="متن پیام"
                  />

                  <button
                    type="submit"
                    disabled={
                      sending ||
                      (!content.trim() && !selectedImage)
                    }
                    className="header-button shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sending
                      ? "در حال انجام…"
                      : editingMessage
                        ? "ذخیره"
                        : "ارسال"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

export default function ChatConversationPage() {
  return (
    <Suspense
      fallback={
        <main className="container py-20 text-center text-sm">
          در حال بارگذاری گفت‌وگو…
        </main>
      }
    >
      <RequireAuth>
        <ChatConversationContent />
      </RequireAuth>
    </Suspense>
  );
}

function ChatConversationContent() {
  const params = useParams<{ id: string }>();
  const conversationId = Number(params.id);

  if (!Number.isInteger(conversationId) || conversationId < 1) {
    return (
      <main className="container py-20 text-center">
        شناسه گفت‌وگو معتبر نیست.
      </main>
    );
  }

  return <ChatContent conversationId={conversationId} />;
}
