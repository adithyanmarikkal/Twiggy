import { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Bot,
  Package,
  ShoppingBag,
  Store,
  User as UserIcon,
} from "lucide-react";
import {
  getCart,
  getMe,
  getStoredToken,
  setStoredConversationId,
  setStoredToken,
} from "./api";
import { AuthView } from "./components/AuthView";
import { CartDrawer } from "./components/CartDrawer";
import { GenieChat } from "./components/GenieChat";
import { OrdersView } from "./components/OrdersView";
import { ProfileView } from "./components/ProfileView";
import { RestaurantsView } from "./components/RestaurantsView";
import type { Cart, Order, UserProfile } from "./types";

type Tab = "genie" | "restaurants" | "orders" | "profile";

export function App() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [tab, setTab] = useState<Tab>("genie");
  const [cartOpen, setCartOpen] = useState(false);

  const loadSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setProfile(null);
      setCart(null);
      setCheckingAuth(false);
      return;
    }

    try {
      const [me, currentCart] = await Promise.all([
        getMe(),
        getCart().catch(() => null),
      ]);
      setProfile(me);
      setCart(currentCart);
    } catch {
      setStoredToken(null);
      setProfile(null);
      setCart(null);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const refreshCart = useCallback(() => {
    getCart()
      .then(setCart)
      .catch(() => {});
  }, []);

  const handleLogout = () => {
    setStoredToken(null);
    setStoredConversationId(null);
    setProfile(null);
    setCart(null);
    setTab("genie");
  };

  const handleOrderPlaced = (_order: Order) => {
    setCartOpen(false);
    refreshCart();
    setTab("orders");
  };

  if (checkingAuth) {
    return (
      <div className="auth-page">
        <div className="muted">Loading Genie by Twiggy...</div>
      </div>
    );
  }

  if (!profile) {
    return <AuthView onAuthenticated={loadSession} />;
  }

  const itemCount = cart?.item_count ?? 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="row-gap">
            <div className="brand-icon small">
              <Bot size={18} />
            </div>
            <div>
              <div className="row-gap" style={{ gap: "0.35rem" }}>
                <span className="brand-title">Genie</span>
                <span className="brand-sub">by Twiggy</span>
              </div>
            </div>
            <div className="guardrail-chips">
              <span className="guardrail-chip capitalize">{profile.diet}</span>
              {profile.allergens.slice(0, 2).map((a) => (
                <span key={a} className="guardrail-chip capitalize">
                  <Ban size={11} />
                  No {a}
                </span>
              ))}
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Main navigation">
            <button
              type="button"
              className={tab === "genie" ? "active" : ""}
              onClick={() => setTab("genie")}
            >
              <Bot size={15} />
              <span>Order Chat</span>
            </button>
            <button
              type="button"
              className={tab === "restaurants" ? "active" : ""}
              onClick={() => setTab("restaurants")}
            >
              <Store size={15} />
              <span>Restaurants</span>
            </button>
            <button
              type="button"
              className={tab === "orders" ? "active" : ""}
              onClick={() => setTab("orders")}
            >
              <Package size={15} />
              <span>Orders</span>
            </button>
            <button
              type="button"
              className={tab === "profile" ? "active" : ""}
              onClick={() => setTab("profile")}
            >
              <UserIcon size={15} />
              <span>Profile</span>
            </button>
          </nav>

          <button
            type="button"
            className="cart-btn"
            onClick={() => {
              refreshCart();
              setCartOpen(true);
            }}
          >
            <ShoppingBag size={16} />
            <span>Cart</span>
            {itemCount > 0 && <span className="cart-count">{itemCount}</span>}
          </button>
        </div>
      </header>

      <main className="main-container">
        {tab === "genie" && (
          <GenieChat profile={profile} onCartOrOrderChanged={refreshCart} />
        )}
        {tab === "restaurants" && (
          <RestaurantsView
            defaultCity={profile.city}
            onCartUpdated={setCart}
          />
        )}
        {tab === "orders" && <OrdersView />}
        {tab === "profile" && (
          <ProfileView
            profile={profile}
            onProfileUpdated={setProfile}
            onLogout={handleLogout}
          />
        )}
      </main>

      <CartDrawer
        open={cartOpen}
        cart={cart}
        onClose={() => setCartOpen(false)}
        onCartUpdated={setCart}
        onOrderPlaced={handleOrderPlaced}
      />
    </div>
  );
}
