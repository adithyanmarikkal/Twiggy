import { useCallback, useEffect, useState } from "react";
import {
  addCartItem,
  clearCart,
  clearToken,
  getCart,
  getMe,
  getToken,
  removeCartItem,
  updateCartItem,
} from "./api";
import AuthForm from "./components/AuthForm";
import CartPanel from "./components/CartPanel";
import OrdersPanel from "./components/OrdersPanel";
import ProfileEditor from "./components/ProfileEditor";
import RestaurantList from "./components/RestaurantList";
import RestaurantMenu from "./components/RestaurantMenu";

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [showProfile, setShowProfile] = useState(false);
  const [showCart, setShowCart] = useState(false);
  const [showOrders, setShowOrders] = useState(false);
  const [lastPlacedOrder, setLastPlacedOrder] = useState(null);
  const [selectedRestaurant, setSelectedRestaurant] = useState(null);

  const [cart, setCart] = useState(null);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartError, setCartError] = useState("");
  const [addingDishId, setAddingDishId] = useState(null);

  const loadUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setCart(null);
      setCheckingAuth(false);
      return;
    }

    try {
      const [me, userCart] = await Promise.all([getMe(), getCart()]);
      setUser(me);
      setCart(userCart);
    } catch {
      clearToken();
      setUser(null);
      setCart(null);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  function handleLogout() {
    clearToken();
    setUser(null);
    setCart(null);
    setShowProfile(false);
    setShowCart(false);
    setShowOrders(false);
    setLastPlacedOrder(null);
    setSelectedRestaurant(null);
    setCartError("");
  }

  async function handleAddToCart(dishId) {
    setCartError("");
    setAddingDishId(dishId);
    try {
      const updated = await addCartItem(dishId, 1);
      setCart(updated);
    } catch (err) {
      setCartError(err.message);
    } finally {
      setAddingDishId(null);
    }
  }

  async function handleUpdateCartQuantity(itemId, quantity) {
    setCartError("");
    setCartLoading(true);
    try {
      const updated = await updateCartItem(itemId, quantity);
      setCart(updated);
    } catch (err) {
      setCartError(err.message);
    } finally {
      setCartLoading(false);
    }
  }

  async function handleRemoveCartItem(itemId) {
    setCartError("");
    setCartLoading(true);
    try {
      const updated = await removeCartItem(itemId);
      setCart(updated);
    } catch (err) {
      setCartError(err.message);
    } finally {
      setCartLoading(false);
    }
  }

  async function handleClearCart() {
    setCartError("");
    setCartLoading(true);
    try {
      const updated = await clearCart();
      setCart(updated);
    } catch (err) {
      setCartError(err.message);
    } finally {
      setCartLoading(false);
    }
  }

  async function handleOrderPlaced(createdOrder) {
    const refreshedCart = await getCart();
    setCart(refreshedCart);
    setShowCart(false);
    setLastPlacedOrder(createdOrder);
    setShowOrders(true);
  }

  if (checkingAuth) {
    return (
      <main className="container">
        <p>Loading...</p>
      </main>
    );
  }

  return (
    <main className="container">
      <header className="row-between header">
        <h1>Twiggy</h1>
        {user && (
          <div className="row">
            <span className="muted">
              {user.full_name} ({user.diet}
              {user.city ? `, ${user.city}` : ""})
            </span>
            <button type="button" onClick={() => setShowCart((prev) => !prev)}>
              Cart ({cart?.item_count ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setShowOrders((prev) => !prev)}
            >
              Orders
            </button>
            <button
              type="button"
              onClick={() => setShowProfile((prev) => !prev)}
            >
              {showProfile ? "Hide Profile" : "Profile"}
            </button>
            <button type="button" onClick={handleLogout}>
              Logout
            </button>
          </div>
        )}
      </header>

      {!user ? (
        <AuthForm onAuthenticated={loadUser} />
      ) : (
        <div className="stack">
          {showCart && (
            <CartPanel
              cart={cart}
              loading={cartLoading}
              error={cartError}
              onUpdateQuantity={handleUpdateCartQuantity}
              onRemoveItem={handleRemoveCartItem}
              onClearCart={handleClearCart}
              onOrderPlaced={handleOrderPlaced}
              onClose={() => setShowCart(false)}
            />
          )}

          {showOrders && (
            <OrdersPanel
              initialOrder={lastPlacedOrder}
              onClose={() => setShowOrders(false)}
            />
          )}

          {showProfile && (
            <ProfileEditor
              user={user}
              onUpdated={(updated) => setUser(updated)}
              onClose={() => setShowProfile(false)}
            />
          )}

          {selectedRestaurant && (
            <RestaurantMenu
              restaurant={selectedRestaurant}
              onBack={() => {
                setSelectedRestaurant(null);
                setCartError("");
              }}
              onAddToCart={handleAddToCart}
              addingDishId={addingDishId}
              cartError={cartError}
            />
          )}

          <RestaurantList
            defaultCity={user.city || ""}
            selectedId={selectedRestaurant?.id ?? null}
            onSelectRestaurant={(r) => {
              setSelectedRestaurant(r);
              setCartError("");
            }}
          />
        </div>
      )}
    </main>
  );
}
