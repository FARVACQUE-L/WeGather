import { router } from "expo-router";

import { EventForm } from "@/components/EventForm";
import { useEvent } from "@/context/EventContext";
import { ApiError, api } from "@/lib/api";

// Modification de l'événement, réservée à l'hôte (contrôlé par le serveur).
export default function EditEventScreen() {
  const { uuid, event, reload } = useEvent();

  if (!event) return null;

  const editEvent = async (body: FormData) => {
    try {
      await api(`/api/events/${uuid}`, { method: "PUT", body });
    } catch (error) {
      return error instanceof ApiError
        ? error.message
        : "Une erreur est survenue, veuillez réessayer.";
    }
    // Met à jour tous les écrans de l'événement avant d'y revenir.
    await reload();
    router.back();
  };

  return <EventForm event={event} onSubmit={editEvent} />;
}
