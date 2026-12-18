import Header from "../components/Header";
import HeroSection from "../components/HeroSection";
import LogoTicker from "../components/LogoTicker";
import ServicesGrid from "../components/ServicesGrid";
import Methodology from "../components/Methodology";
import ProcessTimeline from "../components/ProcessTimeline";
import ClientShowcase from "../components/ClientShowcase";
import GoogleReviews from "../components/GoogleReviews";
import BlogPreview from "../components/BlogPreview";
import WhatsAppForm from "../components/WhatsAppForm";
import Footer from "../components/Footer";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col w-full bg-white">
      <Header />
      <HeroSection />
      <LogoTicker />
      <a className="bg-[#153f3b] text-white px-6 py-5 text-center font-semibold hover:underline" href="/diagnostico-gratuito">Seu site carrega rápido no celular? <span className="text-[#ffad8f]">Faça o teste gratuito →</span></a>
      <ServicesGrid />
      <Methodology />
      <ProcessTimeline />
      <ClientShowcase />
      <GoogleReviews />
      <BlogPreview />
      <WhatsAppForm />
      <Footer />
    </main>
  );
}