import "./orchard-loading.css";

export function OrchardParade() {
  return <div className="orchard-loading-track" aria-hidden="true">
    <div className="orchard-loading-parade">
      {Array.from({ length: 6 }, (_, index) => <span key={index} />)}
    </div>
  </div>;
}
