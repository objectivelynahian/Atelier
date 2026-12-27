"use client";

import { useState } from "react";
import { CheckCircle2, Clock, Mail, MapPin, Phone } from "lucide-react";
import { toast } from "sonner";
import { useStorefront } from "@/context/StorefrontContext";

export default function ContactPage() {
  const { settings } = useStorefront();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) {
      toast.error("Please enter your name and message.");
      return;
    }
    setSent(true);
    toast.success("Message received by our Dhaka concierge!");
  };

  return (
    <div className="bg-[#F7F3EB] text-[#072E2B]">
      <section className="border-b border-[#C8A253]/20 bg-[var(--brand-bg)] text-brand-text">
        <div className="mx-auto max-w-[1400px] px-5 py-14 sm:px-8 lg:px-10">
          <p className="text-xs font-medium tracking-[0.18em] text-brand-text">
            Fragrance Concierge
          </p>
          <h1 className="mt-2 font-serif text-4xl font-light sm:text-5xl">
            Contact {settings.storeName}
          </h1>
          <p className="mt-2 max-w-xl text-sm text-brand-text/70">
            Need a personal fragrance recommendation, corporate gift set, or
            order update? Reach our Dhaka team anytime.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-[1400px] gap-10 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:px-10">
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-[#072E2B]/12 bg-white p-7">
            <h2 className="font-serif text-2xl text-[#072E2B]">
              Dhaka Studio &amp; Support
            </h2>
            <ul className="mt-5 space-y-4 text-sm text-[#072E2B]/80">
              <li className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#8C6D2E]" />
                <span>{settings.address}</span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="h-4 w-4 shrink-0 text-[#8C6D2E]" />
                <span>{settings.contactPhone} (Phone / WhatsApp)</span>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-[#8C6D2E]" />
                <span>{settings.contactEmail}</span>
              </li>
              <li className="flex items-center gap-3">
                <Clock className="h-4 w-4 shrink-0 text-[#8C6D2E]" />
                <span>{settings.businessHours}</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#072E2B]/12 bg-[var(--brand-bg)] p-7 text-brand-text">
            <h3 className="font-serif text-2xl text-brand-text">
              Delivery &amp; Payment Policy
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-brand-text/75">
              <li>
                • Inside Dhaka delivery: ৳{settings.deliveryInsideDhaka} (24–48
                hours)
              </li>
              <li>
                • Outside Dhaka delivery: ৳{settings.deliveryOutsideDhaka} (2–4
                days nationwide)
              </li>
              <li>
                • Cash on Delivery (COD) and Manual bKash Send Money accepted
              </li>
              <li>
                • Instant replacement guaranteed for any transit breakage
              </li>
            </ul>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-[#072E2B]/12 bg-white p-7 sm:p-9">
            {sent ? (
              <div className="py-12 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[#072E2B]" />
                <h2 className="mt-4 font-serif text-3xl text-[#072E2B]">
                  Thank You, {name}
                </h2>
                <p className="mt-2 text-sm text-[#072E2B]/70">
                  Our fragrance concierge has received your message and will
                  reply shortly.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setName("");
                    setPhone("");
                    setMessage("");
                  }}
                  className="mt-6 rounded-full border border-[#072E2B] px-6 py-2 text-xs font-semibold text-[#072E2B]"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <h2 className="font-serif text-3xl font-light text-[#072E2B]">
                  Send a Note to Our Concierge
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-semibold text-[#072E2B]"
                    >
                      Your Name *
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full name"
                      className="mt-1.5 h-11 w-full rounded-lg border border-[#072E2B]/20 bg-[#F7F3EB]/40 px-3.5 text-sm focus:border-[#072E2B] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-phone"
                      className="block text-xs font-semibold text-[#072E2B]"
                    >
                      Phone / WhatsApp
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="mt-1.5 h-11 w-full rounded-lg border border-[#072E2B]/20 bg-[#F7F3EB]/40 px-3.5 text-sm focus:border-[#072E2B] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-semibold text-[#072E2B]"
                  >
                    How Can We Help? *
                  </label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Ask for a scent recommendation, gift box, or help with an order..."
                    className="mt-1.5 w-full rounded-lg border border-[#072E2B]/20 bg-[#F7F3EB]/40 px-3.5 py-2.5 text-sm focus:border-[#072E2B] focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="h-12 rounded-full bg-[var(--brand-bg)] px-8 text-xs font-semibold tracking-[0.16em] text-brand-text transition hover:bg-[var(--brand-bg)]"
                >
                  Send Message
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
