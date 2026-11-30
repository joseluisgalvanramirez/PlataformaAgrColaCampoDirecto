import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Screen } from "../types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { photos, productImages } from "../assets/photos";
import { formatDate, formatMoney, formatNumber } from "../lib/domain";
import { useStore } from "../store/StoreContext";

export function ProductDetail({
  go,
  add,
  productId,
  lotId,
}: {
  readonly go: (screen: Screen, lotId?: string) => void;
  readonly add: (productId: string, lotId: string, cantidad?: number) => void;
  readonly productId: string;
  readonly lotId?: string;
}) {
  const { state } = useStore();
  const [qty, setQty] = useState(1);
  const product = state.products.find((item) => item.id === productId);
  const lot =
    state.lots.find((item) => item.id === lotId && item.productoId === productId) ??
    state.lots
      .filter((item) => item.productoId === productId && item.cantidadDisponible > 0)
      .sort((a, b) => a.fechaCaducidad.localeCompare(b.fechaCaducidad))[0];
  const price = state.prices.find((item) => item.productoId === productId);
  const supplier = state.suppliers.find((item) => item.id === lot?.proveedorId);

  if (!product || !lot || !price || !supplier) {
    return (
      <main className="client-page">
        <button className="back" onClick={() => go("catalogo")}>
          <Icon name="arrow" /> Volver al catálogo
        </button>
        <section className="panel empty-state">
          <Icon name="box" size={42} />
          <h1>Producto sin lote disponible</h1>
          <p>Elige otro producto con inventario para consultar su trazabilidad.</p>
          <Button onClick={() => go("catalogo")}>Ir al catálogo</Button>
        </section>
      </main>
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
    <main className="client-page">
      <button className="back" onClick={() => go("catalogo")}>
        <Icon name="arrow" /> Volver al catálogo
      </button>
      <div className="detail-layout">
        <section>
          <div className="detail-photo">
            <img src={productImages[product.codigo] ?? photos.vegetables} alt={product.nombre} />
            <Badge>{product.organico ? "Orgánico" : product.categoria}</Badge>
          </div>
          <div className="trace">
            <button
              className="qr-link"
              onClick={() => go("etiqueta", lot.id)}
              aria-label={`Abrir información del lote ${lot.codigo}`}
            >
              <QRCodeSVG
                value={payload}
                size={86}
                level="M"
                includeMargin
                title={`Código QR del lote ${lot.codigo}`}
              />
            </button>
            <div>
              <span className="eyebrow">TRAZABILIDAD VERIFICADA</span>
              <h3>Conoce el origen de tu producto</h3>
              <p>El QR abre la etiqueta real del lote {lot.codigo}.</p>
            </div>
            <Icon name="check" />
          </div>
        </section>
        <section className="detail-copy">
          <div className="detail-top">
            <span>ID {product.codigo}</span>
            <Badge tone="blue">Calidad {lot.calidad.toLowerCase()}</Badge>
          </div>
          <h1>{product.nombre}</h1>
          <p>
            Producto fresco de la categoría {product.categoria.toLowerCase()}, seleccionado y
            almacenado bajo trazabilidad desde su cosecha.
          </p>
          <div className="big-price">
            <b>{formatMoney(price.precioVenta)}</b>
            <span>MXN / {product.unidad}</span>
          </div>
          <div className="stock">
            <i /> Disponible <span>{formatNumber(lot.cantidadDisponible)} kg en existencia</span>
          </div>
          <div className="facts">
            <div>
              <span>LOTE</span>
              <b>{lot.codigo}</b>
            </div>
            <div>
              <span>COSECHA</span>
              <b>{formatDate(lot.fechaCosecha)}</b>
            </div>
            <div>
              <span>ORIGEN</span>
              <b>{supplier.nombre}</b>
            </div>
            <div>
              <span>CADUCIDAD</span>
              <b>{formatDate(lot.fechaCaducidad)}</b>
            </div>
          </div>
          <div className="price-tiers">
            <div>
              <span>Precio normal</span>
              <b>
                {formatMoney(price.precioVenta)} / {product.unidad}
              </b>
            </div>
            <div>
              <span>Mayoreo</span>
              <b>
                {formatMoney(price.precioMayoreo)} / {product.unidad}
              </b>
            </div>
            <div>
              <span>Restaurante</span>
              <b>
                {formatMoney(price.precioRestaurante)} / {product.unidad}
              </b>
            </div>
          </div>
          <div className="buy-row">
            <div className="stepper">
              <button onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
              <b>{qty}</b>
              <button
                onClick={() => setQty(Math.min(lot.cantidadDisponible, qty + 1))}
                disabled={qty >= lot.cantidadDisponible}
              >
                +
              </button>
            </div>
            <span>{product.unidad}</span>
            <strong>{formatMoney(qty * price.precioVenta)}</strong>
          </div>
          <Button
            full
            icon="cart"
            disabled={lot.cantidadDisponible === 0}
            onClick={() => {
              add(product.id, lot.id, qty);
              go("carrito");
            }}
          >
            {lot.cantidadDisponible > 0 ? "Agregar al carrito" : "Sin existencias"}
          </Button>
        </section>
      </div>
    </main>
  );
}
