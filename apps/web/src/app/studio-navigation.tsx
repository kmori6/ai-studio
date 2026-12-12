import type { SvgIconComponent } from "@mui/icons-material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import MemoryOutlinedIcon from "@mui/icons-material/MemoryOutlined";
import MenuOpenRoundedIcon from "@mui/icons-material/MenuOpenRounded";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import {
  Box,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListSubheader,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { features, studioCategories } from "./studio-features";

const homeItem = { href: "/", title: "ホーム", Icon: HomeOutlinedIcon };
const modelsItem = {
  href: "/models",
  title: "モデル管理",
  Icon: MemoryOutlinedIcon,
};
const navigationGroups = studioCategories.map((label) => ({
  label,
  items: features.filter(({ category }) => category === label),
}));

type NavigationItem = { href: string; title: string; Icon: SvgIconComponent };

const focusOutline = {
  outline: "2px solid",
  outlineColor: "grey.700",
  outlineOffset: -2,
};

const menuButtonStyle = {
  width: 44,
  height: 44,
  flexShrink: 0,
  color: "grey.700",
  "&.Mui-focusVisible": focusOutline,
};

function StudioBrand({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Stack
      component={Link}
      to="/"
      aria-label="AI Studio ホーム"
      onClick={onNavigate}
      direction="row"
      sx={{
        alignItems: "center",
        gap: 1,
        width: "fit-content",
        minHeight: 44,
        px: 0.5,
        color: "grey.900",
        textDecoration: "none",
        borderRadius: 1,
        "&:focus-visible": focusOutline,
      }}
    >
      <Box
        component="img"
        src={`${import.meta.env.BASE_URL}ai-studio.svg`}
        alt=""
        width={32}
        height={32}
        sx={{ display: "block", flexShrink: 0 }}
      />
      {!collapsed && (
        <Typography
          component="span"
          sx={{ fontSize: 16, fontWeight: 650, whiteSpace: "nowrap" }}
        >
          AI Studio
        </Typography>
      )}
    </Stack>
  );
}

function NavigationLink({
  item: { href, title, Icon },
  collapsed,
  onNavigate,
}: {
  item: NavigationItem;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  return (
    <ListItem disablePadding>
      <Tooltip title={collapsed ? title : ""} placement="right" arrow>
        <ListItemButton
          component={NavLink}
          to={href}
          end
          aria-label={collapsed ? title : undefined}
          onClick={onNavigate}
          sx={(theme) => ({
            minHeight: { xs: 44, md: 38 },
            gap: 1.25,
            px: collapsed ? 0 : 1.5,
            justifyContent: collapsed ? "center" : "flex-start",
            borderRadius: "8px",
            color: "grey.800",
            fontSize: 14,
            lineHeight: 1.35,
            "@media (hover: hover)": {
              "&:hover": {
                bgcolor: alpha(
                  theme.palette.primary.main,
                  theme.palette.action.hoverOpacity,
                ),
                color: "primary.main",
              },
            },
            "&:active, &[aria-current='page']": {
              bgcolor: "primary.light",
              color: "primary.main",
            },
            "&[aria-current='page']": {
              fontWeight: 600,
            },
            "&.Mui-focusVisible": {
              ...focusOutline,
              outlineColor: "primary.main",
              color: "primary.main",
            },
          })}
        >
          <ListItemIcon sx={{ color: "inherit", minWidth: 0 }}>
            <Icon sx={{ fontSize: 20 }} />
          </ListItemIcon>
          {!collapsed && (
            <Box component="span" sx={{ textWrap: "balance" }}>
              {title}
            </Box>
          )}
        </ListItemButton>
      </Tooltip>
    </ListItem>
  );
}

function NavigationLinks({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Stack
      component="nav"
      id="studio-navigation"
      aria-label="メインメニュー"
      sx={{ minHeight: 0, flex: 1 }}
    >
      <Stack
        sx={{
          minHeight: 0,
          flex: 1,
          overflowY: "auto",
          scrollbarWidth: "thin",
          gap: collapsed ? 1 : 1.5,
          px: 1,
          pb: 1,
        }}
      >
        <List disablePadding>
          <NavigationLink
            item={homeItem}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        </List>
        {navigationGroups.map(({ label, items }) => (
          <List
            key={label}
            aria-label={label}
            disablePadding
            sx={{
              display: "grid",
              gap: 0.25,
              borderTop: collapsed ? 1 : 0,
              borderColor: "grey.200",
              pt: collapsed ? 0.75 : 0,
            }}
          >
            {!collapsed && (
              <ListSubheader
                disableSticky
                aria-hidden="true"
                sx={{
                  bgcolor: "transparent",
                  color: "grey.700",
                  px: 1.5,
                  fontSize: 12,
                  lineHeight: "22px",
                }}
              >
                {label}
              </ListSubheader>
            )}
            {items.map((item) => (
              <NavigationLink
                key={item.href}
                item={item}
                collapsed={collapsed}
                onNavigate={onNavigate}
              />
            ))}
          </List>
        ))}
      </Stack>
      <List
        disablePadding
        sx={{ p: 1, flexShrink: 0, borderTop: 1, borderColor: "grey.200" }}
      >
        <NavigationLink
          item={modelsItem}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
      </List>
    </Stack>
  );
}

function MobileNavigation() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <Stack
        component="header"
        direction="row"
        sx={{
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 56,
          px: 1.5,
          bgcolor: "grey.50",
          borderBottom: 1,
          borderColor: "grey.200",
        }}
      >
        <StudioBrand />
        <IconButton
          aria-label="メインメニューを開く"
          aria-expanded={open}
          aria-controls={open ? "studio-navigation" : undefined}
          onClick={() => setOpen(true)}
          sx={menuButtonStyle}
        >
          <MenuRoundedIcon fontSize="small" />
        </IconButton>
      </Stack>
      <Drawer
        open={open}
        onClose={close}
        slotProps={{
          paper: {
            "aria-label": "メインメニュー",
            sx: { width: "min(280px, 100vw)", bgcolor: "grey.50" },
          },
        }}
      >
        <Stack
          direction="row"
          sx={{
            alignItems: "center",
            justifyContent: "space-between",
            minHeight: 64,
            px: 1.5,
          }}
        >
          <StudioBrand onNavigate={close} />
          <IconButton
            aria-label="メインメニューを閉じる"
            onClick={close}
            sx={menuButtonStyle}
          >
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>
        <NavigationLinks onNavigate={close} />
      </Drawer>
    </>
  );
}

export function StudioNavigation({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const desktop = useMediaQuery((theme) => theme.breakpoints.up("md"));
  if (!desktop) return <MobileNavigation />;

  const toggleLabel = collapsed
    ? "サイドメニューを展開"
    : "サイドメニューを折りたたむ";

  return (
    <Stack
      component="header"
      sx={{
        minHeight: 0,
        minWidth: 0,
        bgcolor: "grey.50",
        borderRight: 1,
        borderColor: "grey.200",
      }}
    >
      <Stack
        direction={collapsed ? "column" : "row"}
        sx={{
          flexShrink: 0,
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 64,
          px: collapsed ? 0 : 1.5,
          pt: collapsed ? 0.75 : 0,
          pb: collapsed ? 0.5 : 0,
        }}
      >
        <StudioBrand collapsed={collapsed} />
        <Tooltip title={toggleLabel} placement={collapsed ? "right" : "bottom"}>
          <IconButton
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            aria-controls="studio-navigation"
            onClick={onToggle}
            sx={menuButtonStyle}
          >
            {collapsed ? (
              <MenuRoundedIcon fontSize="small" />
            ) : (
              <MenuOpenRoundedIcon fontSize="small" />
            )}
          </IconButton>
        </Tooltip>
      </Stack>
      <NavigationLinks collapsed={collapsed} />
    </Stack>
  );
}
