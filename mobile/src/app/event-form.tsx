import { router } from "expo-router";

import { EventForm } from "@/components/EventForm";
import { ApiError, api } from "@/lib/api";
import type { EventData } from "@/types/event";

// Création d'un événement.
export default function EventFormScreen() {
  const createEvent = async (body: FormData) => {
    try {
      const event = await api<EventData>("/api/events", {
        method: "POST",
        body,
      });
      // Remplace le formulaire : « retour » ramène à la liste.
      router.replace({
        pathname: "/event/[uuid]",
        params: { uuid: event.event_uuid },
      });
    } catch (error) {
      return error instanceof ApiError
        ? error.message
        : "Une erreur est survenue, veuillez réessayer.";
    }
  };

  return <EventForm onSubmit={createEvent} />;
}
