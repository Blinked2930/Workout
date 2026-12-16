// src/pages/Settings.tsx
import React from 'react';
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
  Button
} from '@mui/material';
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom';
import CategoryIcon from '@mui/icons-material/Category';
import StorageIcon from '@mui/icons-material/Storage';
import SettingsIcon from '@mui/icons-material/Settings';
import DirectionsBikeIcon from '@mui/icons-material/DirectionsBike';

interface MenuItem {
  text: string;
  icon: React.ReactNode;
  path: string;
  description: string;
}

export default function Settings() {
  const location = useLocation();

  const menuItems: MenuItem[] = [
    { 
      text: 'Exercise DB', 
      icon: <StorageIcon />, 
      path: '/exercises',
      description: 'Browse, create, and edit saved exercises'
    },
    { 
      text: 'Categories', 
      icon: <CategoryIcon />, 
      path: '/settings/categories',
      description: 'Manage exercise categories and subcategories'
    },
  ];

  const handleConnectWahoo = () => {
    const clientId = import.meta.env.VITE_WAHOO_CLIENT_ID || 'YOUR_WAHOO_CLIENT_ID';
    const redirectUri = encodeURIComponent(`${window.location.origin}/api/wahoo-auth-callback`);
    const wahooAuthUrl = `https://api.wahoofitness.com/oauth/authorize?client_id=${clientId}&response_type=code&redirect_uri=${redirectUri}&scope=user_write+workouts_read`;
    window.location.href = wahooAuthUrl;
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 800 }}>
        Settings
      </Typography>
      
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 }}>
        {/* Sidebar Navigation */}
        <Paper sx={{ width: { xs: '100%', md: 300 }, flexShrink: 0, mb: { xs: 3, md: 0 }, p: 1 }}>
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
                <ListItem 
                  key={item.path} 
                  disablePadding
                  sx={{
                    '& .MuiListItemButton-root': {
                      borderRadius: 2,
                      color: isSelected ? 'primary.main' : 'inherit',
                      '&:hover': {
                        backgroundColor: 'action.hover',
                      },
                      '&.Mui-selected': {
                        backgroundColor: 'action.selected',
                      },
                    },
                  }}
                >
                  <ListItemButton
                    component={RouterLink}
                    to={item.path}
                    selected={isSelected}
                    sx={{ px: 2, py: 1.5 }}
                  >
                    <ListItemIcon sx={{ minWidth: 40, color: 'inherit' }}>
                      {item.icon}
                    </ListItemIcon>
                    <ListItemText 
                      primary={item.text}
                      secondary={item.description}
                      primaryTypographyProps={{
                        variant: 'body1',
                        color: isSelected ? 'primary' : 'text.primary',
                        fontWeight: isSelected ? 700 : 400
                      }}
                      secondaryTypographyProps={{ fontSize: '0.75rem' }}
                    />
                  </ListItemButton>
                </ListItem>
              );
            })}
          </List>

          <Divider sx={{ my: 2 }} />

          {/* Wahoo Fitness API Integration Card */}
          <Box sx={{ p: 2, bgcolor: 'rgba(0, 212, 255, 0.05)', borderRadius: 3, border: '1px solid rgba(0, 212, 255, 0.2)' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <DirectionsBikeIcon sx={{ color: '#00d4ff' }} />
              <Typography sx={{ fontWeight: 800 }}>Wahoo Fitness</Typography>
            </Box>
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2, fontSize: '0.8rem' }}>
              Sync heart rate and cardio sessions automatically from your Wahoo devices.
            </Typography>
            <Button 
              fullWidth 
              variant="contained" 
              onClick={handleConnectWahoo} 
              sx={{ bgcolor: '#00d4ff', color: '#000', fontWeight: 800 }}
            >
              Connect Wahoo 🚴
            </Button>
          </Box>
        </Paper>
        
        {/* Main Content Area */}
        <Box sx={{ flexGrow: 1 }}>
          <Outlet />
        </Box>
      </Box>
    </Container>
  );
}