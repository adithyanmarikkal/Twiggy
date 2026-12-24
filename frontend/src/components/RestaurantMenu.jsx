import { useEffect, useState } from "react";
import { getRestaurantMenu } from "../api";

export default function RestaurantMenu({
  restaurant,
  onBack,
  onAddToCart,
  addingDishId,
  cartError,
}) {
  const [dishes, setDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    getRestaurantMenu(restaurant.id)
      .then((data) => {
        if (!cancelled) setDishes(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [restaurant.id]);

  return (
    <div className="panel">
      <div className="row-between">
        <div>
          <h2>{restaurant.name} — Menu</h2>
          <p className="muted">
            {restaurant.cuisine} · {restaurant.city}
          </p>
        </div>
        <button type="button" onClick={onBack}>
          Close Menu
        </button>
      </div>

      {loading && <p>Loading menu...</p>}
      {error && <p className="error">{error}</p>}
      {cartError && <p className="error">{cartError}</p>}
      {!loading && !error && dishes.length === 0 && (
        <p className="muted">No matching dishes on this menu.</p>
      )}

      {!loading && !error && dishes.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Dish</th>
              <th>Type</th>
              <th>Jain</th>
              <th>Spice</th>
              <th>Allergens</th>
              <th>Prep</th>
              <th>Rating</th>
              <th>Price</th>
              <th>Cart</th>
            </tr>
          </thead>
          <tbody>
            {dishes.map((d) => (
              <tr key={d.id}>
                <td>{d.name}</td>
                <td>{d.veg_type}</td>
                <td>{d.jain_friendly ? "Yes" : "No"}</td>
                <td>{d.spice_level}</td>
                <td>{d.allergens.length ? d.allergens.join(", ") : "-"}</td>
                <td>{d.prep_minutes}m</td>
                <td>{d.rating}</td>
                <td>{d.price}</td>
                <td>
                  <button
                    type="button"
                    disabled={addingDishId === d.id}
                    onClick={() => onAddToCart(d.id)}
                  >
                    {addingDishId === d.id ? "Adding..." : "Add"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
