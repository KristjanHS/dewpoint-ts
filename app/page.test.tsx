// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Page from "./page";

// Plotly is loaded via `dynamic(() => import("react-plotly.js"), { ssr: false })`.
// Under jsdom there is no Next runtime, so mock next/dynamic itself (not the
// react-plotly.js package) to return a synchronous stub — we assert our wiring,
// not the chart. See docs/plans/2026-06-24-test-framework-design.md, decision 4.
vi.mock("next/dynamic", () => ({
  default: () => function PlotStub() {
    return <div data-testid="plot-stub" />;
  },
}));

beforeEach(() => {
  // The mount effect fires fetchWeather(); give it a benign response so the
  // component settles instead of throwing on a real network call.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ weather: { main: {} } }),
    }))
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("<Page />", () => {
  it("renders the heading and core controls", () => {
    render(<Page />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Dew Point Advisor" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use GPS" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use City" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Location & Weather" })
    ).toBeInTheDocument();
  });

  it("renders the heatmap section with the mocked Plot stub", () => {
    render(<Page />);
    expect(
      screen.getByRole("heading", { level: 2, name: "Dew point heatmap" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("plot-stub")).toBeInTheDocument();
  });

  describe("advice", () => {
    // Every sentence recommendation() can return.
    const ADVICE = /Outdoor dew point is (lower|higher)\.|Dew points are close\./;
    const outdoorTemp = () => screen.getByLabelText("Outdoor temperature (°C)");
    const outdoorRh = () => screen.getByLabelText("Outdoor humidity (%)");

    it("shows none while the weather is loading", () => {
      vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
      render(<Page />);
      expect(screen.queryByText(ADVICE)).not.toBeInTheDocument();
      expect(screen.getByText("Loading outdoor weather.")).toBeInTheDocument();
      expect(outdoorTemp()).toHaveValue(null);
      expect(outdoorRh()).toHaveValue(null);
    });

    it("shows none after a failed fetch until both outdoor values are typed in", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: false,
          status: 500,
          json: async () => ({ error: "Missing OPENWEATHER_API_KEY" }),
        }))
      );
      const user = userEvent.setup();
      render(<Page />);
      expect(await screen.findByText("Missing OPENWEATHER_API_KEY")).toBeInTheDocument();
      expect(screen.queryByText(ADVICE)).not.toBeInTheDocument();
      expect(
        await screen.findByText("No advice yet. Enter the outdoor temperature and humidity.")
      ).toBeInTheDocument();

      await user.type(outdoorTemp(), "30");
      expect(screen.queryByText(ADVICE)).not.toBeInTheDocument();
      await user.type(outdoorRh(), "80");
      expect(screen.getByText(/Outdoor dew point is higher\./)).toBeInTheDocument();

      await user.clear(screen.getByLabelText("Indoor humidity (%)"));
      expect(screen.queryByText(ADVICE)).not.toBeInTheDocument();
      await user.type(screen.getByLabelText("Indoor humidity (%)"), "0");
      expect(screen.queryByText(ADVICE)).not.toBeInTheDocument();
      expect(
        screen.getByText("No advice yet. Enter the indoor temperature and humidity.")
      ).toBeInTheDocument();
    });

    it("comes from the fetched weather once it has loaded", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: true,
          status: 200,
          json: async () => ({
            weather: {
              name: "Viimsi",
              sys: { country: "EE" },
              coord: { lat: 59.5, lon: 24.8 },
              main: { temp: 30, humidity: 80 },
            },
            forecast: null,
            picked: {},
          }),
        }))
      );
      render(<Page />);
      expect(await screen.findByText(/Outdoor dew point is higher\./)).toBeInTheDocument();
      expect(outdoorTemp()).toHaveValue(30);
      expect(outdoorRh()).toHaveValue(80);
    });

    it("never pairs a new reading with the previous place's humidity", async () => {
      let main: object = { temp: 30, humidity: 80 };
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: true,
          status: 200,
          json: async () => ({ weather: { name: "Viimsi", main }, forecast: null, picked: {} }),
        }))
      );
      const user = userEvent.setup();
      render(<Page />);
      expect(await screen.findByText(ADVICE)).toBeInTheDocument();
      main = { temp: -5 };
      await user.click(await screen.findByRole("button", { name: "Refresh weather" }));
      await waitFor(() => expect(outdoorTemp()).toHaveValue(-5));
      expect(outdoorRh()).toHaveValue(null);
      expect(screen.queryByText(ADVICE)).not.toBeInTheDocument();
    });
  });
});
