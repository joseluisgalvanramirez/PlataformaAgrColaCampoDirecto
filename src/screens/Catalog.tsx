import { useMemo, useRef, useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { photos, productImages } from "../assets/photos";
import { useStore } from "../store/StoreContext";

export function Catalog({
  open,
  add,
}: {
  readonly open: (productId: string, lotId?: string) => void;
  readonly add: (productId: string, lotId?: string, cantidad?: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("todas");
  const [quality, setQuality] = useState("todas");
  const [organicOnly, setOrganicOnly] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const { state } = useStore();

  const products = useMemo(
    () =>
      state.products
        .map((product) => {
          const price = state.prices.find((item) => item.productoId === product.id);
          const lots = state.lots.filter((lot) => lot.productoId === product.id);
          const selectedLot = [...lots]
            .filter((lot) => lot.cantidadDisponible > 0)
            .sort((a, b) => a.fechaCaducidad.localeCompare(b.fechaCaducidad))[0];
          return {
            name: product.nombre,
            id: product.id,
            codigo: product.codigo,
            category: product.categoria,
            lotId: selectedLot?.id,
            quality: selectedLot?.calidad ?? price?.calidad ?? "Sin lote",
            qualities: [...new Set(lots.map((lot) => lot.calidad))],
            price: price?.precioVenta ?? 0,
            wholesale: price?.precioMayoreo ?? 0,
            stock: lots.reduce((sum, lot) => sum + lot.cantidadDisponible, 0),
            image: productImages[product.codigo] ?? photos.vegetables,
            organic: product.organico,
          };
        })
        .filter((product) => product.price > 0),
    [state.products, state.prices, state.lots],
  );

  const categories = useMemo(
    () => [...new Set(products.map((product) => product.category))],
    [products],
  );
  const qualities = useMemo(
    () => [...new Set(products.flatMap((product) => product.qualities))],
    [products],
  );
  const priceRange = useMemo(() => {
    if (products.length === 0) return "$0 — $0 / kg";
    const values = products.map((product) => product.price);
    return `$${Math.min(...values)} — $${Math.max(...values)} / kg`;
  }, [products]);

  const shown = useMemo(
    () =>
      products.filter((product) => {
        const matchesQuery = product.name.toLowerCase().includes(query.toLowerCase());
        const matchesCategory = category === "todas" || product.category === category;
        const matchesQuality =
          quality === "todas" ||
          product.qualities.length === 0 ||
          product.qualities.includes(quality);
        const matchesOrganic = !organicOnly || product.organic;
        return matchesQuery && matchesCategory && matchesQuality && matchesOrganic;
      }),
    [category, organicOnly, products, quality, query],
  );
  const available = shown.filter((product) => product.stock > 0).length;

  return (
    <main className="catalog">
      <section className="catalog-hero">
        <div>
          <span className="eyebrow">FRESCURA CON TRAZABILIDAD</span>
          <h1>Compra fresco. Compra con origen.</h1>
          <p>Productos seleccionados, disponibles hoy en CampoBodega.</p>
          <div className="hero-search">
            <Icon name="search" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Busca frutas, verduras o productos..."
            />
            <button onClick={() => searchRef.current?.focus()}>Buscar</button>
          </div>
        </div>
      </section>
      <section className="catalog-content">
        <div className="catalog-heading">
          <div>
            <h2>Productos disponibles</h2>
            <p>
              {available} productos listos para tu negocio de {shown.length} encontrados
            </p>
          </div>
          <button
            onClick={() => {
              setCategory("todas");
              setQuality("todas");
              setOrganicOnly(false);
              setQuery("");
            }}
          >
            <Icon name="filter" /> Limpiar filtros
          </button>
        </div>
        <div className="filter-pills">
          <select
            className="pill-select"
            aria-label="Filtrar por categoría"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="todas">Categoría: todas</option>
            {categories.map((item) => (
              <option value={item} key={item}>
                {item}
              </option>
            ))}
          </select>
          <select
            className="pill-select"
            aria-label="Filtrar por calidad"
            value={quality}
            onChange={(event) => setQuality(event.target.value)}
          >
            <option value="todas">Calidad: todas</option>
            {qualities.map((item) => (
              <option value={item} key={item}>
                {item}
              </option>
            ))}
          </select>
          <button
            className={organicOnly ? "active" : ""}
            onClick={() => setOrganicOnly((current) => !current)}
          >
            {organicOnly ? "Solo orgánicos" : "Todos"}
            <Icon name="chevron" size={14} />
          </button>
          <span className="pill-info">{priceRange}</span>
        </div>
        <div className="product-grid">
          {shown.map((p) => (
            <article className="product-card" key={p.id}>
              <button className="product-img" onClick={() => open(p.id, p.lotId)}>
                <img src={p.image} alt={p.name} />
                {p.organic && <Badge>Orgánico</Badge>}
              </button>
              <div className="product-info">
                <div>
                  <span>ID {p.codigo}</span>
                  <Badge tone="blue">Calidad {p.quality}</Badge>
                </div>
                <button className="product-title" onClick={() => open(p.id, p.lotId)}>
                  {p.name}
                </button>
                <p>
                  <Icon name="box" size={14} />
                  {p.stock} kg disponibles
                </p>
                <div className="product-price">
                  <div>
                    <b>${p.price}</b>
                    <span>/ kg</span>
                    <small>Mayoreo ${p.wholesale}</small>
                  </div>
                  <Button
                    icon="plus"
                    disabled={!p.lotId || p.stock === 0}
                    onClick={() => add(p.id, p.lotId)}
                  >
                    Agregar
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
        {shown.length === 0 && (
          <div className="empty-state compact">
            <Icon name="search" size={32} />
            <p>
              {state.products.length === 0
                ? "La bodega aún no tiene productos publicados en el catálogo."
                : "No encontramos productos con esos filtros."}
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
