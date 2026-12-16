import Link from "next/link";

export default function FrontDesk() {
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Front desk</h1>
          <p>Manage the reception desk for Hotel Kohinoor, Bhabhua.</p>
        </div>
        <Link className="button" href="/reservations">Open reservations</Link>
      </div>

      <section className="panel" aria-labelledby="setup">
        <h2 id="setup">Property setup</h2>
        <ul className="setup-list">
          <li><span>Room inventory and rates</span><span>Pending setup</span></li>
          <li><span>Website booking connection</span><span>Pending setup</span></li>
          <li><span>Staff accounts and permissions</span><span>Pending setup</span></li>
        </ul>
      </section>
    </>
  );
}
