import type { Metadata } from "next";
import "./home.css";
import SiteHeader from "@/components/SiteHeader";
import HeroSection from "@/components/home/HeroSection";
import FeaturedBooks from "@/components/home/FeaturedBooks";
import HowItWorks from "@/components/home/HowItWorks";
import TransactionTypes from "@/components/home/TransactionTypes";
import PlatformFeatures from "@/components/home/PlatformFeatures";
import FinalCTA from "@/components/home/FinalCTA";
import SiteFooter from "@/components/home/SiteFooter";

export const metadata: Metadata = {
  title: "بوکوراژ | تبادل، اهدا و امانت کتاب",
  description:
    "در بوکوراژ کتاب پیدا کن، کتاب‌هایت را به اشتراک بگذار و تجربه‌ای تازه از تبادل، اهدا و امانت کتاب داشته باش.",
};

export default function Home() {
  return (
    <div className="home-page">
      <SiteHeader homeLinks />
      <main>
        <HeroSection />
        <FeaturedBooks />
        <HowItWorks />
        <TransactionTypes />
        <PlatformFeatures />
        <FinalCTA />
      </main>
      <SiteFooter />
    </div>
  );
}
