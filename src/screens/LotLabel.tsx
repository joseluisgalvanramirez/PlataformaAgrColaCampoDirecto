import { QRCodeSVG } from "qrcode.react";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { formatDate, formatNumber } from "../lib/domain";
import { canAccess, homeForRole } from "../lib/permissions";
import { useStore } from "../store/StoreContext";
import type { Screen } from "../types";

export function LotLabel({
  lotId,
  go,
}: {
  lotId?: string;
  go: (screen: Screen, lotId?: string) => void;
}) {
  const { state, currentUser } = useStore();
  const lot = state.lots.find((item) => item.id === lotId);
  const product = state.products.find((item) => item.id === lot?.productoId);
  const supplier = state.suppliers.find((item) => item.id === lot?.proveedorId);
  const ownLot = currentUser?.rol !== "agricultor" || lot?.proveedorId === currentUser.proveedorId;
  const canSeeInventory = canAccess(currentUser?.rol ?? "admin", "inventario");
  const backScreen: Screen = canSeeInventory
    ? "inventario"
    : homeForRole(currentUser?.rol ?? "admin");

  if (!lot || !product || !supplier || !ownLot) {
    return (
      <>
        <PageTitle
          eyebrow="TRAZABILIDAD / ETIQUETA"
          title="Etiqueta de lote"
          subtitle="Selecciona un lote válido para generar su etiqueta."
        />
        <section className="panel empty-state">
          <Icon name="qr" size={42} />
          <h2>Lote no disponible</h2>
          <p>
            {lot
              ? "No tienes acceso a la etiqueta de este lote."
              : "Regresa al inventario y selecciona un lote existente."}
          </p>
          <Button onClick={() => go(backScreen)}>
            {canSeeInventory ? "Ir al inventario" : "Volver al inicio"}
          </Button>
        </section>
      </>
    );
  }

  const payload = JSON.stringify({
    tipo: "lote",
    id: lot.codigo,
    producto: product.nombre,
    proveedor: supplier.nombre,
    fechaCosecha: lot.fechaCosecha,
  });

  return (
    <>
      <div className="print-actions">
        <Button variant="outline" icon="arrow" onClick={() => go(backScreen)}>
          {canSeeInventory ? "Volver al inventario" : "Volver al inicio"}
        </Button>
        <Button icon="download" onClick={() => window.print()}>
          Imprimir etiqueta
        </Button>
      </div>
      <section className="panel print-label">
        <div className="label-heading">
          <div>
            <span className="eyebrow">CAMPOBODEGA · TRAZABILIDAD</span>
            <h1>Etiqueta de lote</h1>
          </div>
          <span className="label-brand">CB</span>
        </div>
        <div className="label-grid">
          <div className="label-qr">
            <QRCodeSVG
              value={payload}
              size={210}
              level="M"
              includeMargin
              title={`Código QR del lote ${lot.codigo}`}
            />
            <small>Escanea para consultar el origen</small>
          </div>
          <dl className="label-details">
            <div>
              <dt>ID del lote</dt>
              <dd>{lot.codigo}</dd>
            </div>
            <div>
              <dt>Producto</dt>
              <dd>{product.nombre}</dd>
            </div>
            <div>
              <dt>Proveedor</dt>
              <dd>{supplier.nombre}</dd>
            </div>
            <div>
              <dt>Fecha de cosecha</dt>
              <dd>{formatDate(lot.fechaCosecha)}</dd>
            </div>
            <div>
              <dt>Fecha de caducidad</dt>
              <dd>{formatDate(lot.fechaCaducidad)}</dd>
            </div>
            <div>
              <dt>Cantidad recibida</dt>
              <dd>{formatNumber(lot.cantidadRecibida)} kg</dd>
            </div>
          </dl>
        </div>
        <p className="label-footer">
          Conservar esta etiqueta en condiciones de humedad controlada. CampoBodega · {lot.codigo}
        </p>
      </section>
    </>
  );
}
