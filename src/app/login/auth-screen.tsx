import Image from "next/image";
import styles from "./login.module.css";

export function AuthScreen({ heading, description, illustrationSrc, children }: {
  heading: string;
  description: string;
  illustrationSrc?: string;
  children: React.ReactNode;
}) {
  return (
    <main className={styles.screen}>
      <section className={styles.card} aria-labelledby="auth-heading">
        <div className={styles.brand}>
          <Image
            className={styles.brandLogo}
            src="/kohinoor-logo-gold-cuts.png"
            alt=""
            width={38}
            height={38}
          />
          Hotel Kohinoor PMS
        </div>
        <h1 id="auth-heading">{heading}</h1>
        <p>{description}</p>
        {children}
      </section>
      <div className={illustrationSrc ? styles.illustration : styles.photo}>
        <Image
          src={illustrationSrc ?? "/hotel-reception.jpg"}
          alt={illustrationSrc ? "" : "Hotel Kohinoor reception"}
          fill
          sizes="(max-width: 720px) 100vw, 52vw"
        />
      </div>
    </main>
  );
}
