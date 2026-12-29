import type { Metadata } from "next";
import Image from "next/image";
import BioInteractive from "./BioInteractive";
import styles from "./page.module.css";

const siteUrl = "https://www.eyagencia.com.br/diego";

export const metadata: Metadata = {
  title: "Diego Lemes | E-commerce, Tecnologia e IA na Prática",
  description:
    "Conheça Diego Lemes: formação em gestão de e-commerce pela ComSchool, mais de 11 anos de experiência e mais de 200 projetos implementados. Projetos, IA, livros e conhecimento aplicado.",
  alternates: { canonical: siteUrl },
  openGraph: {
    title: "Diego Lemes | Projetos, Tecnologia e Conhecimento",
    description: "Mais de 11 anos de experiência em e-commerce, mais de 200 projetos implementados e tecnologia aplicada a negócios.",
    url: siteUrl,
    siteName: "Diego Lemes · EyAgencia",
    locale: "pt_BR",
    type: "profile",
    images: [{ url: "/eyagencia-logo-verde.png", width: 1200, height: 630, alt: "EyAgencia" }]
  },
  robots: { index: true, follow: true }
};

export default function DiegoBioPage() {
  const personSchema = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": siteUrl + "#profile",
    url: siteUrl,
    name: "Diego Lemes — projetos e conhecimento aplicado",
    mainEntity: {
      "@type": "Person",
      "@id": siteUrl + "#diego",
      name: "Diego Lemes",
      url: siteUrl,
      sameAs: ["https://www.instagram.com/tidiegolemes/"],
      alumniOf: { "@type": "EducationalOrganization", name: "ComSchool" },
      knowsAbout: ["Gestão de e-commerce", "Marketing digital", "Inteligência artificial aplicada", "Automação", "Gestão de projetos"],
      worksFor: { "@type": "Organization", name: "EyAgencia", url: "https://www.eyagencia.com.br/" },
      description: "Profissional de e-commerce com mais de 11 anos de experiência, mais de 200 projetos implementados e atuação na EyAgencia e Velo Delivery."
    }
  };

  return (
    <div className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema).replace(/</g, "\\u003c") }} />
      <div className={styles.ambient} aria-hidden="true" />
      <div className={styles.shell}>
        <div className={styles.brandBar}>
          <a className={styles.brand} href="/" aria-label="Voltar ao site EyAgencia">
            <Image src="/eyagencia-logo-verde.png" alt="EyAgencia" width={170} height={58} priority />
          </a>
          <span className={styles.brandTag}><span className={styles.signal} /> PÁGINA PESSOAL</span>
        </div>

        <BioInteractive />

        <footer className={styles.footer}>
          <span><strong>Diego Lemes</strong> · Construir, aprender e compartilhar.</span>
          <a href="/">Um projeto do ecossistema EyAgencia ↗</a>
        </footer>
      </div>
    </div>
  );
}
