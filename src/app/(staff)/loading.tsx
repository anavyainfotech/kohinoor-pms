import styles from "./loading.module.css";

export default function StaffLoading() {
  return (
    <section className={styles.skeleton} role="status" aria-label="Loading PMS page">
      <div className={styles.heading} aria-hidden="true">
        <span className={styles.line} />
        <span className={styles.shortLine} />
      </div>
      <div className={styles.cards} aria-hidden="true">
        {[0, 1, 2, 3].map((card) => <span className={styles.card} key={card} />)}
      </div>
      <div className={styles.panels} aria-hidden="true">
        {[0, 1].map((panel) => (
          <div className={styles.panel} key={panel}>
            <span className={styles.shortLine} />
            {[0, 1, 2].map((row) => <span className={styles.row} key={row} />)}
          </div>
        ))}
      </div>
    </section>
  );
}
