export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export const SUPPORTED_CITIES = [
  "Bengaluru",
  "Chennai",
  "Delhi",
  "Hyderabad",
  "Mumbai",
  "Pune",
] as const;

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  city: string | null;
  delivery_address: string | null;
  diet: DietType;
  allergens: string[];
  default_budget: string | number;
  is_active: boolean;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string | null;
  rating: number;
  price_band: number;
  is_open: boolean;
  min_prep_minutes: number;
  distance_km?: number | null;
  delivery_eta_minutes?: number | null;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: string | number;
  prep_minutes: number;
  rating: number;
}

export interface CartItem {
  id: string;
  dish_id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  quantity: number;
  unit_price: string | number;
  line_total: string | number;
}

export interface Cart {
  cart_id: string;
  items: CartItem[];
  item_count: number;
  subtotal: string | number;
}

export interface OrderPreviewItem {
  dish_id: string;
  dish_name: string;
  quantity: number;
  unit_price: string | number;
  line_total: string | number;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  restaurant_id: string;
  restaurant_name: string;
  items: OrderPreviewItem[];
  item_count: number;
  subtotal: string | number;
  requires_additional_confirmation: boolean;
  message: string;
}

export interface OrderItem {
  id: string;
  dish_id: string;
  dish_name: string;
  quantity: number;
  unit_price: string | number;
  line_total: string | number;
}

export interface Order {
  id: string;
  restaurant_id: string;
  status: "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED";
  total_amount: string | number;
  delivery_address: string;
  placed_at: string;
  updated_at: string;
  delivered_at: string | null;
  items?: OrderItem[];
}

export interface ToolCallLog {
  call_id?: string;
  name: string;
  arguments: Record<string, unknown>;
  result?: unknown;
  is_error?: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolCallLog[];
  isStreaming?: boolean;
  statusText?: string;
  pendingApprovalType?: "normal" | "high_value" | null;
}
