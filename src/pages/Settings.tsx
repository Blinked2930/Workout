import React, { useState } from "react";
import {
  Box,
  Typography,
  Container,
  Paper,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  Button,
  Alert,
} from "@mui/material";
import { Link as RouterLink, Outlet, useLocation } from "react-router-dom";
import { useAction, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import CategoryIcon from "@mui/icons-material/Category";
import SettingsIcon from "@mui/icons-material/Settings";
import DirectionsBikeIcon from "@mui/icons-material/DirectionsBike";
import SyncIcon from "@mui/icons-material/Sync";

interface MenuItem {
  text: string;
  icon: React.ReactNode;
  path: string;
  description: string;
}

export default function Settings() {
  const location = useLocation();
  const status = useQuery(api.wahoo.getConnectionStatus);
  const syncWahoo = useAction(api.wahoo.syncRecentWorkouts);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncErr, setSyncErr] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const menuItems: MenuItem[] = [
    {
      text: "Categories",
      icon: <CategoryIcon />,
      path: "/settings/categories",
      description: "Manage exercise categories and subcategories",
    },
  ];

  const handleConnectWahoo = () => {
    const clientId = import.meta.env.VITE_WAHOO_CLIENT_ID;
    const convexSiteUrl = import.meta.env.VITE_CONVEX_SITE_URL;
    if (!clientId || !convexSiteUrl) {
      setSyncErr("Set VITE_WAHOO_CLIENT_ID and VITE_CONVEX_SITE_URL in your env first.");
      return;
    }
    const redirectUri = encodeURIComponent(`${convexSiteUrl}/wahoo-callback`);
    const scope = encodeURIComponent("user_read workouts_read offline_data");
    window.location.href = `https://api.wahooligan.com/oauth/authorize?client_id=${clientId}&response_type=code&redirect_uri=${redirectUri}&scope=${scope}`;
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncErr(null);
    setSyncMsg(null);
    try {
      const res = await syncWahoo({});
      setSyncMsg(`Imported/updated ${res.imported} Wahoo workout(s), ${res.withZones} with heart-rate zones.`);
    } catch (e: any) {
      setSyncErr(e?.message || "Sync failed.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 800 }}>
        Settings
      </Typography>

      <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 3 }}>
        <Paper sx={{ width: { xs: "100%", md: 300 }, flexShrink: 0, mb: { xs: 3, md: 0 }, p: 1 }}>
          <List>
            <ListItem>
              <ListItemIcon>
                <SettingsIcon />
              </ListItemIcon>
              <ListItemText primary="General Settings" primaryTypographyProps={{ fontWeight: 800 }} />
            </ListItem>
            <Divider sx={{ my: 1 }} />
            {menuItems.map((item) => {
              const isSelected = location.pathname === item.path;
              return (
                <ListItem key={item.path} disablePadding>
                  <ListItemButton
                    component={RouterLink}
                    to={item.path}
                    selected={isSelected}
                    sx={{ px: 2, py: 1.5, borderRadius: 2 }}
                  >
                    <ListItemIcon sx={{ minWidth: 40, color: "inherit" }}>
                      {item.icon}
                    </ListItemIcon>
                    <ListItemText
                      primary={item.text}
                      secondary={item.description}
                      secondaryTypographyProps={{ fontSize: "0.75rem" }}
                    />
                  </ListItemButton>
                </ListItem>
              );
            })}
          </List>

          <Divider sx={{ my: 2 }} />

          <Box sx={{ p: 2, bgcolor: "rgba(0, 212, 255, 0.05)", borderRadius: 3, border: "1px solid rgba(0, 212, 255, 0.2)" }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
              <DirectionsBikeIcon sx={{ color: "#00d4ff" }} />
              <Typography sx={{ fontWeight: 800 }}>Wahoo Fitness</Typography>
            </Box>
            <Typography variant="body2" sx={{ color: "text.secondary", mb: 1.5, fontSize: "0.8rem" }}>
              {status?.connected
                ? `Connected · last updated ${new Date(status.updatedAt).toLocaleDateString()}`
                : "Not connected yet."}
            </Typography>
            {syncMsg && <Alert severity="success" sx={{ mb: 1.5, py: 0.5 }}>{syncMsg}</Alert>}
            {syncErr && <Alert severity="error" sx={{ mb: 1.5, py: 0.5 }}>{syncErr}</Alert>}
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              <Button
                fullWidth
                variant="contained"
                onClick={handleConnectWahoo}
                sx={{ bgcolor: "#00d4ff", color: "#000", fontWeight: 800 }}
              >
                {status?.connected ? "Reconnect Wahoo 🚴" : "Connect Wahoo 🚴"}
              </Button>
              {status?.connected && (
                <Button
                  fullWidth
                  variant="outlined"
                  startIcon={<SyncIcon />}
                  disabled={syncing}
                  onClick={handleSyncNow}
                >
                  {syncing ? "Syncing..." : "Sync Workouts Now"}
                </Button>
              )}
            </Box>
          </Box>
        </Paper>

        <Box sx={{ flexGrow: 1 }}>
          <Outlet />
        </Box>
      </Box>
    </Container>
  );
}