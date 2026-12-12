import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import NorthEastRoundedIcon from "@mui/icons-material/NorthEastRounded";
import {
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Stack,
  Typography,
} from "@mui/material";
import { useRef, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { AgentPanel } from "../features/agent/agent-panel";
import { features } from "./studio-features";
import { StudioNavigation } from "./studio-navigation";

const sidebarPreferenceKey = "ai-studio:sidebar-collapsed";

export function Layout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(sidebarPreferenceKey) === "true";
    } catch {
      return false;
    }
  });
  const workspaceColumns = `${sidebarCollapsed ? 64 : 216}px minmax(0, 1fr)`;
  const [agentOpen, setAgentOpen] = useState(false);
  const agentToggle = useRef<HTMLButtonElement>(null);
  return (
    <Box
      sx={{
        minHeight: "100dvh",
        height: { md: "100dvh" },
        display: { md: "grid" },
        gridTemplateColumns: {
          md: workspaceColumns,
          lg: agentOpen ? `${workspaceColumns} 400px` : workspaceColumns,
        },
        gridTemplateRows: { md: "minmax(0, 1fr)" },
      }}
    >
      <StudioNavigation
        collapsed={sidebarCollapsed}
        onToggle={() => {
          const collapsed = !sidebarCollapsed;
          setSidebarCollapsed(collapsed);
          try {
            localStorage.setItem(sidebarPreferenceKey, String(collapsed));
          } catch {
            // The menu still works when browser storage is unavailable.
          }
        }}
      />
      <Box
        component="main"
        sx={{
          width: "100%",
          maxWidth: 1380,
          mx: "auto",
          px: { xs: 1.5, sm: 2, lg: 3 },
          py: { xs: 2, md: 2.5 },
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Button
          ref={agentToggle}
          size="small"
          startIcon={<ChatBubbleOutlineRoundedIcon />}
          aria-controls="studio-agent"
          aria-expanded={agentOpen}
          onClick={() => setAgentOpen((value) => !value)}
          sx={{ alignSelf: "flex-end", flexShrink: 0, mb: 1 }}
        >
          {agentOpen ? "エージェントを閉じる" : "エージェントを開く"}
        </Button>
        <Box
          id="agent-page"
          sx={{ minWidth: 0, minHeight: 0, flex: 1, overflowY: { md: "auto" } }}
        >
          <Outlet />
        </Box>
      </Box>
      <AgentPanel
        open={agentOpen}
        close={() => {
          setAgentOpen(false);
          agentToggle.current?.focus({ preventScroll: true });
        }}
      />
    </Box>
  );
}

export function StudioHome() {
  return (
    <Stack spacing={1.5}>
      <Typography variant="h1">AI Studio</Typography>
      <Box
        sx={{
          display: "grid",
          gap: 1.25,
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            sm: "repeat(2, minmax(0, 1fr))",
            lg: "repeat(3, minmax(0, 1fr))",
          },
        }}
      >
        {features.map(({ href, title, model, description, Icon }) => (
          <Card key={href}>
            <CardActionArea component={Link} to={href} sx={{ height: "100%" }}>
              <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: "center" }}
                >
                  <Box
                    sx={{
                      display: "grid",
                      placeItems: "center",
                      p: 0.75,
                      borderRadius: 2,
                      color: "primary.main",
                      bgcolor: "primary.light",
                    }}
                  >
                    <Icon />
                  </Box>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="h2">{title}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {model}
                    </Typography>
                  </Box>
                  <NorthEastRoundedIcon fontSize="small" color="primary" />
                </Stack>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 1 }}
                >
                  {description}
                </Typography>
              </CardContent>
            </CardActionArea>
          </Card>
        ))}
      </Box>
    </Stack>
  );
}
