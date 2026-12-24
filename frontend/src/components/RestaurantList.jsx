import { useEffect, useState } from "react";
import { listRestaurants } from "../api";

export default function RestaurantList({
  defaultCity,
  selectedId,
  onSelectRestaurant,
}) {
  const [city, setCity] = useState(defaultCity || "");
  const [cuisine, setCuisine] = useState("");
  const [minRating, setMinRating] = useState("");
  const [maxPriceBand, setMaxPriceBand] = useState("");
  const [isOpen, setIsOpen] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [deliveryLat, setDeliveryLat] = useState("");
  const [deliveryLng, setDeliveryLng] = useState("");

  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function fetchRestaurants(overrides = null) {
    const f = overrides || {
      city,
      cuisine,
      minRating,
      maxPriceBand,
      isOpen,
      vegOnly,
      deliveryLat,
      deliveryLng,
    };

    if (!f.city.trim() && !defaultCity) {
      setRestaurants([]);
      setError("Enter a city (or set one in your profile) to list restaurants.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const data = await listRestaurants({
        city: f.city.trim() || undefined,
        cuisine: f.cuisine.trim() || undefined,
        min_rating: f.minRating !== "" ? f.minRating : undefined,
        max_price_band: f.maxPriceBand !== "" ? f.maxPriceBand : undefined,
        is_open: f.isOpen !== "" ? f.isOpen : undefined,
        veg_only: f.vegOnly ? true : undefined,
        delivery_lat: f.deliveryLat !== "" ? f.deliveryLat : undefined,
        delivery_lng: f.deliveryLng !== "" ? f.deliveryLng : undefined,
      });
      setRestaurants(data);
    } catch (err) {
      setError(err.message);
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchRestaurants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultCity]);

  function handleSubmit(e) {
    e.preventDefault();
    fetchRestaurants();
  }

  return (
    <div className="panel">
      <h2>Restaurants</h2>

      <form onSubmit={handleSubmit} className="filters">
        <label>
          City
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder={defaultCity || "e.g. Bengaluru"}
          />
        </label>

        <label>
          Cuisine
          <input
            type="text"
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            placeholder="e.g. South Indian"
          />
        </label>

        <label>
          Min Rating (0-5)
          <input
            type="number"
            min="0"
            max="5"
            step="0.1"
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
          />
        </label>

        <label>
          Max Price Band (1-4)
          <select
            value={maxPriceBand}
            onChange={(e) => setMaxPriceBand(e.target.value)}
          >
            <option value="">Any</option>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
            <option value="4">4</option>
          </select>
        </label>

        <label>
          Status
          <select value={isOpen} onChange={(e) => setIsOpen(e.target.value)}>
            <option value="">Any</option>
            <option value="true">Open only</option>
            <option value="false">Closed only</option>
          </select>
        </label>

        <label>
          Delivery Lat
          <input
            type="number"
            step="any"
            value={deliveryLat}
            onChange={(e) => setDeliveryLat(e.target.value)}
            placeholder="optional"
          />
        </label>

        <label>
          Delivery Lng
          <input
            type="number"
            step="any"
            value={deliveryLng}
            onChange={(e) => setDeliveryLng(e.target.value)}
            placeholder="optional"
          />
        </label>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={vegOnly}
            onChange={(e) => setVegOnly(e.target.checked)}
          />
          Veg only
        </label>

        <div className="filter-actions">
          <button type="submit" disabled={loading}>
            {loading ? "Loading..." : "Search"}
          </button>
        </div>
      </form>

      {error && <p className="error">{error}</p>}

      {!loading && !error && restaurants.length === 0 && (
        <p className="muted">No restaurants found.</p>
      )}

      <ul className="list">
        {restaurants.map((r) => (
          <li
            key={r.id}
            className={`card ${selectedId === r.id ? "selected" : ""}`}
          >
            <div className="row-between">
              <strong>{r.name}</strong>
              <span>
                {r.rating} ★ | {"$".repeat(r.price_band)} |{" "}
                {r.is_open ? "Open" : "Closed"}
              </span>
            </div>
            <div className="muted">
              {r.cuisine} · {r.city} · Prep {r.min_prep_minutes}m
              {r.distance_km != null && ` · ${r.distance_km} km`}
              {r.delivery_eta_minutes != null && ` · ETA ${r.delivery_eta_minutes}m`}
            </div>
            {r.description && <p>{r.description}</p>}
            <button type="button" onClick={() => onSelectRestaurant(r)}>
              View Menu
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
