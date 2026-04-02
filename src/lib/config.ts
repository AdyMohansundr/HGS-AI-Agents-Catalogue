export type SolutionCategory = {
  id: string;
  name: string;
  description: string;
  color: string;
};

export const solutionCategories: SolutionCategory[] = [
  {
    id: "financial-services",
    name: "Financial Services",
    description:
      "Manage accounts, transactions, and payments with secure, intelligent banking solutions.",
    color: "#2A3B8F",
  },
  {
    id: "logistics",
    name: "Logistics",
    description:
      "Optimize supply chains, shipments, and operations with real-time tracking and coordination.",
    color: "#C84545",
  },
  {
    id: "human-relation",
    name: "Human Relation",
    description:
      "Streamline recruiting, onboarding, and employee management with intelligent automation.",
    color: "#7AB7C7",
  },
  {
    id: "medical",
    name: "Medical",
    description:
      "Comprehensive medical platform integrating care workflows and support operations.",
    color: "#4A9D4B",
  },
  {
    id: "data-analysis",
    name: "Data Analysis",
    description:
      "Transform raw data into actionable insights with AI-powered analytics and visualization.",
    color: "#6B46C1",
  },
  {
    id: "retail",
    name: "Retail",
    description:
      "Enhance sales operations and customer experiences across all retail channels.",
    color: "#B45309",
  },
];

export const solution =
  solutionCategories.find((category) => category.id === "human-relation") ??
  solutionCategories[0];

export type AssistantProfile = {
  id: string;
  projectName: string;
  name: string;
  shortDescription: string;
  enabled: boolean;
};

export type AssistantToolSettings = {
  fileUploadEnabled: boolean;
};

export const logisticsAssistants: AssistantProfile[] = [
  {
    id: "69b05008d1077e0fe07a7e20",
    projectName: "test_ask_2",
    name: "Friday",
    shortDescription:
      "Expert shipping and handling virtual agent. Specializes in managing disputes and assisting in FAQ/Troubleshooting.",
    enabled: true,
  },
  {
    id: "sam-coming-soon",
    projectName: "",
    name: "Sam",
    shortDescription:
      "Create personalized itineraries, find the best deals, and manage bookings with expert travel guidance.",
    enabled: false,
  },
  {
    id: "lin-coming-soon",
    projectName: "",
    name: "Lin",
    shortDescription:
      "Break down language barriers with real-time speech translation in over 100 languages using Azure's advanced technology.",
    enabled: false,
  },
];

export const humanRelationAssistants: AssistantProfile[] = [
  {
    id: "harmony-coming-soon",
    projectName: "",
    name: "Harmony",
    shortDescription:
      "Streamline employee scheduling, payroll management, and HR operations with intelligent workforce optimization.",
    enabled: false,
  },
  {
    id: "69c729dbd3c9914b949aeac2",
    projectName: "test_ask_2",
    name: "Joanna",
    shortDescription:
      "Optimize team productivity with intelligent staff management, performance tracking, and resource allocation solutions.",
    enabled: true,
  },
  {
    id: "walle-coming-soon",
    projectName: "",
    name: "Wall-E",
    shortDescription:
      "Automate workforce operations with intelligent scheduling, compliance tracking, and employee engagement optimization.",
    enabled: false,
  },
  {
    id: "evie-coming-soon",
    projectName: "",
    name: "Evie",
    shortDescription:
      "Coordinate meetings, manage calendars, and optimize scheduling with intelligent conflict resolution and availability tracking.",
    enabled: false,
  },
  {
    id: "simon-coming-soon",
    projectName: "",
    name: "Simon",
    shortDescription:
      "Interactive call center training simulator that helps new employees practice customer service scenarios with realistic role-play.",
    enabled: false,
  },
];

export const joannaAssistant =
  humanRelationAssistants.find((assistant) => assistant.id === "69c729dbd3c9914b949aeac2") ??
  humanRelationAssistants[0];

export const assistantsByCategory: Partial<Record<string, AssistantProfile[]>> = {
  logistics: logisticsAssistants,
  "human-relation": humanRelationAssistants,
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};
