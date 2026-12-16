export default function Reservations() {
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Reservations</h1>
          <p>Website, walk-in and phone bookings will appear here.</p>
        </div>
      </div>
      <section className="panel empty-state">
        <h2>Reservations setup pending</h2>
        <p>Room inventory and booking storage must be connected before staff can take reservations.</p>
      </section>
    </>
  );
}
