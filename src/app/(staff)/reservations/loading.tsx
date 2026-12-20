import styles from "../loading.module.css";

export default function ReservationsLoading() {
  return (
    <section className={styles.skeleton} role="status" aria-label="Loading reservations">
      <div className={styles.heading} aria-hidden="true">
        <span className={styles.line} />
        <span className={styles.shortLine} />
      </div>
      <div className={styles.calendar} aria-hidden="true">
        {Array.from({ length: 8 }, (_, column) => (
          <div className={styles.calendarColumn} key={column}>
            <span className={styles.shortLine} />
            {[0, 1, 2, 3].map((row) => <span className={styles.row} key={row} />)}
          </div>
        ))}
      </div>
    </section>
  );
}
