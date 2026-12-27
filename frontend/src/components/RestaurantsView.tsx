import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Clock,
  Flame,
  Plus,
  Search,
  Star,
  Store,
} from "lucide-react";
import { addToCart, getRestaurantMenu, searchRestaurants } from "../api";
import { SUPPORTED_CITIES, type Cart, type Dish, type Restaurant } from "../types";

interface RestaurantsViewProps {
  defaultCity: string | null;
  onCartUpdated: (cart: Cart) => void;
}

export function RestaurantsView({
  defaultCity,
  onCartUpdated,
}: RestaurantsViewProps) {
  const [city, setCity] = useState<string>(defaultCity || "Bengaluru");
  const [cuisine, setCuisine] = useState("");
  const [minRating, setMinRating] = useState("");
  const [maxPriceBand, setMaxPriceBand] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [vegOnly, setVegOnly] = useState(false);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [menu, setMenu] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(false);
  const [menuLoading, setMenuLoading] = useState(false);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await searchRestaurants({
        city,
        cuisine: cuisine.trim() || undefined,
        min_rating: minRating ? Number(minRating) : undefined,
        max_price_band: maxPriceBand ? Number(maxPriceBand) : undefined,
        is_open: openOnly ? true : undefined,
        veg_only: vegOnly,
      });
      setRestaurants(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load restaurants");
    } finally {
      setLoading(false);
    }
  }, [city, cuisine, minRating, maxPriceBand, openOnly, vegOnly]);

  useEffect(() => {
    loadRestaurants();
  }, [loadRestaurants]);

  const openMenu = async (restaurant: Restaurant) => {
    setSelected(restaurant);
    setMenuLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const dishes = await getRestaurantMenu(restaurant.id);
      setMenu(dishes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load menu");
    } finally {
      setMenuLoading(false);
    }
  };

  const handleAdd = async (dish: Dish) => {
    setAddingDishId(dish.id);
    setError(null);
    setFeedback(null);
    try {
      const updated = await addToCart(dish.id, 1);
      onCartUpdated(updated);
      setFeedback(`Added "${dish.name}" to your cart.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add dish");
    } finally {
      setAddingDishId(null);
    }
  };

  if (selected) {
    return (
      <div className="section-stack">
        <div className="card menu-header">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setSelected(null);
              setMenu([]);
              setFeedback(null);
            }}
          >
            <ArrowLeft size={16} />
            Back to Restaurants
          </button>

          <div className="menu-title-block">
            <div className="row-between">
              <h2>{selected.name}</h2>
              <span className={`status-pill ${selected.is_open ? "open" : "closed"}`}>
                {selected.is_open ? "Open Now" : "Closed"}
              </span>
            </div>
            <p className="muted">
              {selected.cuisine} • {selected.city} •{" "}
              {"₹".repeat(Math.max(1, selected.price_band))} •{" "}
              <Star size={14} className="inline-icon star" /> {selected.rating.toFixed(1)}
            </p>
            {selected.description && <p className="small">{selected.description}</p>}
          </div>
        </div>

        {feedback && <div className="alert-success">{feedback}</div>}
        {error && <div className="alert-error">{error}</div>}

        {menuLoading ? (
          <div className="card empty-state">Loading menu...</div>
        ) : menu.length === 0 ? (
          <div className="card empty-state">
            No eligible dishes found for your dietary and allergen profile.
          </div>
        ) : (
          <div className="dish-grid">
            {menu.map((dish) => (
              <div key={dish.id} className="card dish-card">
                <div className="dish-top">
                  <div className="row-gap">
                    <span
                      className={`veg-dot ${dish.veg_type === "veg" ? "veg" : "nonveg"}`}
                    />
                    <h3>{dish.name}</h3>
                  </div>
                  <span className="price-strong">₹{Number(dish.price).toFixed(0)}</span>
                </div>

                <div className="dish-meta">
                  <span>
                    <Star size={13} className="inline-icon star" /> {dish.rating.toFixed(1)}
                  </span>
                  <span>
                    <Clock size={13} className="inline-icon" /> {dish.prep_minutes} min
                  </span>
                  {dish.spice_level > 0 && (
                    <span>
                      <Flame size={13} className="inline-icon spice" /> Spice{" "}
                      {dish.spice_level}/5
                    </span>
                  )}
                  {dish.jain_friendly && <span className="badge">Jain</span>}
                </div>

                {dish.allergens.length > 0 && (
                  <p className="muted small">
                    Allergens: {dish.allergens.join(", ")}
                  </p>
                )}

                <button
                  type="button"
                  className="btn-primary full-width"
                  disabled={!selected.is_open || addingDishId === dish.id}
                  onClick={() => handleAdd(dish)}
                >
                  <Plus size={15} />
                  {addingDishId === dish.id
                    ? "Adding..."
                    : selected.is_open
                      ? "Add to Cart"
                      : "Restaurant Closed"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="section-stack">
      <div className="card filter-bar">
        <div className="filter-grid">
          <label>
            City
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              {SUPPORTED_CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label>
            Cuisine
            <input
              type="text"
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
              placeholder="e.g. Indian, Chinese"
            />
          </label>

          <label>
            Min Rating
            <select value={minRating} onChange={(e) => setMinRating(e.target.value)}>
              <option value="">Any</option>
              <option value="3.5">3.5+</option>
              <option value="4.0">4.0+</option>
              <option value="4.5">4.5+</option>
            </select>
          </label>

          <label>
            Max Price Band
            <select
              value={maxPriceBand}
              onChange={(e) => setMaxPriceBand(e.target.value)}
            >
              <option value="">Any</option>
              <option value="1">₹ (Budget)</option>
              <option value="2">₹₹ (Moderate)</option>
              <option value="3">₹₹₹ (Upscale)</option>
              <option value="4">₹₹₹₹ (Fine Dining)</option>
            </select>
          </label>
        </div>

        <div className="filter-toggles">
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => setOpenOnly(e.target.checked)}
            />
            Open Now
          </label>
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={vegOnly}
              onChange={(e) => setVegOnly(e.target.checked)}
            />
            Veg Only
          </label>
          <button type="button" className="btn-secondary" onClick={loadRestaurants}>
            <Search size={15} />
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="card empty-state">Searching restaurants...</div>
      ) : restaurants.length === 0 ? (
        <div className="card empty-state">
          <Store size={36} className="muted" />
          <p>No restaurants matched your filters in {city}.</p>
        </div>
      ) : (
        <div className="restaurant-grid">
          {restaurants.map((r) => (
            <button
              key={r.id}
              type="button"
              className="card restaurant-card"
              onClick={() => openMenu(r)}
            >
              <div className="row-between">
                <h3>{r.name}</h3>
                <span className="rating-badge">
                  <Star size={13} /> {r.rating.toFixed(1)}
                </span>
              </div>
              <p className="muted small">
                {r.cuisine} • {"₹".repeat(Math.max(1, r.price_band))} •{" "}
                {r.min_prep_minutes} min prep
              </p>
              {r.description && <p className="restaurant-desc">{r.description}</p>}
              <div className="row-between">
                <span className={`status-pill ${r.is_open ? "open" : "closed"}`}>
                  {r.is_open ? "Open" : "Closed"}
                </span>
                <span className="link-text">View Menu →</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
