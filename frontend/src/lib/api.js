import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({
  baseURL: API,
  withCredentials: true,
});

export const BG_STARRY =
  "https://images.unsplash.com/photo-1507400492013-162706c8c05e?crop=entropy&cs=srgb&fm=jpg&q=85&w=2000";
export const HERO_SUNSET =
  "https://images.unsplash.com/photo-1761485124486-81b09fa6d90b?crop=entropy&cs=srgb&fm=jpg&q=85&w=2000";
export const HERO_PEAKS =
  "https://images.unsplash.com/photo-1769102472300-f12acd3249d1?crop=entropy&cs=srgb&fm=jpg&q=85&w=2000";
