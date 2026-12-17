// src/App.tsx
import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import {
  ThemeProvider, createTheme, CssBaseline, Box, BottomNavigation,
  BottomNavigationAction, Paper, Typography, Button, Dialog,
  DialogTitle, DialogContent, IconButton, Tabs, Tab
} from '@mui/material';
import SettingsIcon from '@mui/icons-material/Settings';
import FitnessCenterIcon from '@mui/icons-material/FitnessCenter';
import DirectionsRunIcon from '@mui/icons-material/DirectionsRun';
import ConstructionIcon from '@mui/icons-material/Construction';
import ShowChartIcon from '@mui/icons-material/ShowChart';
import BarChartIcon from '@mui/icons-material/BarChart';
import CloseIcon from '@mui/icons-material/Close';
import Home from './pages/Home';
import Volume from './pages/Volume';
import Progress from './pages/Progress';
import Cardio from './pages/Cardio';
import Manual from './pages/Manual';
import ExerciseManager from './pages/ExerciseManager';
import Settings from './pages/Settings';
import { ConvexProvider, ConvexReactClient } from 'convex/react';
import { UnitProvider, useUnit } from './context/UnitContext';
import { InstallScreen } from './components/InstallScreen';

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#00d4ff' },
    secondary: { main: '#ff6b35' },
    background: { default: '#0d0d0f', paper: '#16171a' },
    text: { primary: '#f0f0f0', secondary: '#8a8a9a' },
    success: { main: '#00e096' },
    warning: { main: '#ffb800' },
    error: { main: '#ff4d6d' },
  },
  typography: {
    fontFamily: '"Barlow", "Barlow Condensed", sans-serif',
    h1: { fontWeight: 800, letterSpacing: '-0.02em' },
    h2: { fontWeight: 800, letterSpacing: '-0.02em' },
    h3: { fontWeight: 700 },
    h4: { fontWeight: 700 },
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 },
  },
  shape: { borderRadius: 16 },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 700, borderRadius: 14, fontSize: '1rem' },
        containedPrimary: {
          background: 'linear-gradient(135deg, #00d4ff 0%, #0099cc 100%)',
          color: '#0d0d0f',
          boxShadow: '0 4px 20px rgba(0, 212, 255, 0.3)',
          '&:hover': { boxShadow: '0 6px 28px rgba(0, 212, 255, 0.5)' },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          backgroundColor: '#16171a',
          border: '1px solid rgba(255,255,255,0.06)',
        },
      },
    },
    MuiBottomNavigation: {
      styleOverrides: {
        root: {
          backgroundColor: '#16171a',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          height: 76,
        },
      },
    },
    MuiBottomNavigationAction: {
      styleOverrides: {
        root: {
          color: '#555566',
          '&.Mui-selected': { color: '#00d4ff' },
          minWidth: 0,
          flex: 1,
          padding: '8px 2px',
        },
        label: {
          fontFamily: '"Barlow", sans-serif',
          fontWeight: 700,
          fontSize: '0.68rem !important',
          marginTop: '4px',
          whiteSpace: 'nowrap',
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 10, fontWeight: 600, fontFamily: '"Barlow", sans-serif' },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            borderRadius: 12,
            backgroundColor: 'rgba(255,255,255,0.04)',
            '& fieldset': { borderColor: 'rgba(255,255,255,0.1)' },
            '&:hover fieldset': { borderColor: 'rgba(0,212,255,0.4)' },
            '&.Mui-focused fieldset': { borderColor: '#00d4ff' },
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 24,
          background: '#1a1b1f',
          border: '1px solid rgba(255,255,255,0.08)',
        },
      },
    },
    MuiSelect: {
      styleOverrides: { root: { borderRadius: 12 } },
    },
  },
});

const NAV_ITEMS = [
  { label: 'Lift Log', path: '/', icon: FitnessCenterIcon },
  { label: 'Cardio', path: '/cardio', icon: DirectionsRunIcon },
  { label: 'Train', path: '/manual', icon: ConstructionIcon },
  { label: 'Progress', path: '/progress', icon: ShowChartIcon },
  { label: 'Stats', path: '/volume', icon: BarChartIcon },
];

function DemoModal() {
  const isDemo = import.meta.env.VITE_IS_DEMO === 'true';
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isDemo && sessionStorage.getItem('liftlog_demo_seen') !== 'true') {
      setOpen(true);
    }
  }, [isDemo]);

  const handleClose = () => {
    sessionStorage.setItem('liftlog_demo_seen', 'true');
    setOpen(false);
  };

  if (!isDemo) return null;

  return (
    <Dialog
      open={open}
      disableEscapeKeyDown
      PaperProps={{
        sx: {
          p: { xs: 3, md: 4 },
          borderRadius: 4,
          textAlign: 'center',
          maxWidth: 400,
          background: 'radial-gradient(ellipse at top, #1a1b1f 0%, #12141a 100%)',
          border: '1px solid rgba(0, 212, 255, 0.2)',
          boxShadow: '0 8px 32px rgba(0, 212, 255, 0.15)',
        }
      }}
    >
      <Box sx={{ mb: 2 }}>
        <Typography sx={{ fontSize: '3rem', lineHeight: 1 }}>💪</Typography>
      </Box>
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 1 }}>
        RepVault<Box component="span" sx={{ color: '#00d4ff' }}>PAW</Box>
      </Typography>
      <Typography sx={{ color: 'text.secondary', fontSize: '0.95rem', mb: 3 }}>
        A progressive web app built for deep focus and structured training.
      </Typography>

      <Button
        fullWidth variant="contained" size="large" onClick={handleClose}
        sx={{ py: 1.5, fontSize: '1.05rem', background: 'linear-gradient(135deg, #00d4ff 0%, #0099cc 100%)', color: '#0d0d0f', mb: 2 }}
      >
        Try the Live Demo ➔
      </Button>
    </Dialog>
  );
}

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'exercises'>('general');
  const { unit, toggleUnit } = useUnit();

  const getActiveNavIndex = () => {
    const idx = NAV_ITEMS.findIndex(item => item.path === location.pathname);
    return idx >= 0 ? idx : 0;
  };

  const handleNavClick = (index: number) => {
    const item = NAV_ITEMS[index];
    if (item?.path) {
      navigate(item.path);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', background: 'radial-gradient(ellipse at top, #12141a 0%, #0d0d0f 60%)' }}>
      <DemoModal />

      <IconButton
        aria-label="Open settings"
        onClick={() => {
          setSettingsTab('general');
          setSettingsOpen(true);
        }}
        sx={{ position: 'fixed', top: 16, right: 16, zIndex: 100, bgcolor: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(10px)' }}
      >
        <SettingsIcon sx={{ color: '#fff' }} />
      </IconButton>

      {/* Global Settings & Exercise Database Modal */}
      <Dialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        fullWidth
        maxWidth={settingsTab === 'exercises' ? 'md' : 'xs'}
        PaperProps={{
          sx: {
            width: '100%',
            p: 1,
            maxHeight: '90vh',
          }
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 1 }}>
          <span>Settings</span>
          <IconButton size="small" onClick={() => setSettingsOpen(false)} sx={{ color: 'text.secondary' }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <Tabs
          value={settingsTab}
          onChange={(_, val) => setSettingsTab(val)}
          variant="fullWidth"
          sx={{
            px: 2,
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            '& .MuiTab-root': { fontWeight: 700, textTransform: 'none' },
          }}
        >
          <Tab label="General" value="general" />
          <Tab label="Exercise Manager DB" value="exercises" />
        </Tabs>

        <DialogContent sx={{ overflowY: 'auto', px: settingsTab === 'exercises' ? 1 : 3, py: 2 }}>
          {settingsTab === 'general' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 2, bgcolor: 'rgba(255,255,255,0.03)', borderRadius: 3 }}>
                <Typography sx={{ fontWeight: 600 }}>Weight Unit</Typography>
                <Button variant="contained" onClick={toggleUnit} sx={{ bgcolor: '#00d4ff', color: '#000', minWidth: 80 }}>
                  {unit.toUpperCase()}
                </Button>
              </Box>
              <Button
                variant="outlined"
                onClick={() => setSettingsTab('exercises')}
                sx={{ justifyContent: 'space-between', px: 2.5, py: 1.5, borderColor: 'rgba(255,255,255,0.12)', color: '#fff' }}
              >
                <span>Exercise Manager Database</span>
                <Typography component="span" sx={{ color: '#00d4ff', fontWeight: 800, fontSize: '0.85rem' }}>
                  Manage ➔
                </Typography>
              </Button>
            </Box>
          )}

          {settingsTab === 'exercises' && (
            <Box sx={{ '& > .MuiBox-root': { px: { xs: 1, md: 2 }, pt: 1, pb: 2 } }}>
              <ExerciseManager />
            </Box>
          )}
        </DialogContent>
      </Dialog>

      <Box sx={{ flex: 1, overflowY: 'auto', pb: '96px' }}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/volume" element={<Volume />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/cardio" element={<Cardio />} />
          <Route path="/manual" element={<Manual />} />
          <Route path="/exercises" element={<ExerciseManager />} />
          <Route path="/settings/*" element={<Settings />} />
        </Routes>
      </Box>

      {/* BOTTOM NAVIGATION (5 INDIVIDUAL ITEMS) */}
      <Paper elevation={0} sx={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 100, borderRadius: 0 }}>
        <BottomNavigation showLabels value={getActiveNavIndex()} onChange={(_, v) => handleNavClick(v)}>
          {NAV_ITEMS.map(item => {
            const IconComponent = item.icon;
            return (
              <BottomNavigationAction
                key={item.label}
                label={item.label}
                icon={<IconComponent sx={{ fontSize: '1.45rem' }} />}
              />
            );
          })}
        </BottomNavigation>
      </Paper>
    </Box>
  );
}

function InstallGate({ children }: { children: React.ReactNode }) {
  const [isStandalone, setIsStandalone] = useState(true);
  const [bypassInstall, setBypassInstall] = useState(false);

  useEffect(() => {
    const checkStandalone = () => {
      const matchMedia = window.matchMedia('(display-mode: standalone)').matches;
      const navigatorStandalone = (window.navigator as any).standalone === true;
      return matchMedia || navigatorStandalone;
    };

    setIsStandalone(checkStandalone());
    if (sessionStorage.getItem('liftlog_bypass_install') === 'true') {
      setBypassInstall(true);
    }
  }, []);

  if (isStandalone || bypassInstall) {
    return <>{children}</>;
  }

  return <InstallScreen onBypass={() => { sessionStorage.setItem('liftlog_bypass_install', 'true'); setBypassInstall(true); }} />;
}

export default function App() {
  return (
    <ConvexProvider client={convex}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <UnitProvider>
          <InstallGate>
            <Router>
              <AppShell />
            </Router>
          </InstallGate>
        </UnitProvider>
      </ThemeProvider>
    </ConvexProvider>
  );
}