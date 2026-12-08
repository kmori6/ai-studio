import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    background: { default: "#f5f7fa", paper: "#ffffff" },
    primary: { main: "#2349c5", dark: "#19358f", light: "#eaf0ff" },
    text: { primary: "#18263d", secondary: "#52627a" },
    divider: "#dfe5ee",
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily:
      '"Inter", "Hiragino Sans", "Noto Sans CJK JP", "Yu Gothic", system-ui, sans-serif',
    h1: {
      fontSize: "clamp(1.6rem, 3vw, 1.9rem)",
      lineHeight: 1.2,
      fontWeight: 750,
      letterSpacing: "-.035em",
    },
    h2: { fontSize: "1rem", fontWeight: 720 },
    button: { fontWeight: 660, textTransform: "none" },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { minHeight: 38 } },
    },
    MuiTabs: { styleOverrides: { root: { minHeight: 40 } } },
    MuiTab: { styleOverrides: { root: { minHeight: 40, paddingBlock: 6 } } },
    MuiCard: {
      defaultProps: { variant: "outlined" },
      styleOverrides: { root: { borderRadius: 16 } },
    },
    MuiFormHelperText: { styleOverrides: { root: { marginLeft: 0 } } },
  },
});
