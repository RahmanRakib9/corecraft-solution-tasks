import { z } from "zod";
import { Event } from "../../models/Event";
import { AppError } from "../../utils/errors";

const ticketSchema = z.object({
  name: z.enum(["VIP", "REGULAR"]),
  price: z.number().nonnegative(),
  totalQuantity: z.number().int().positive()
});
export const eventCreateSchema = z.object({
  title: z.string().min(3),
  description: z.string().min(10),
  venue: z.string().min(2),
  eventDate: z.coerce.date(),
  totalCapacity: z.number().int().positive(),
  ticketTypes: z.array(ticketSchema).min(1),
  status: z.enum(["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"]).optional()
});
export const eventUpdateSchema = eventCreateSchema.partial();

function validateInventory(input: { totalCapacity: number; ticketTypes: { name: string; totalQuantity: number }[] }) {
  const total = input.ticketTypes.reduce((sum, ticket) => sum + ticket.totalQuantity, 0);
  if (total !== input.totalCapacity) throw new AppError(400, "Ticket quantities must equal event capacity", "INVALID_INVENTORY");
  const names = input.ticketTypes.map(ticket => ticket.name);
  if (new Set(names).size !== names.length) throw new AppError(400, "Duplicate ticket categories", "INVALID_INVENTORY");
}

export async function createEvent(input: z.infer<typeof eventCreateSchema>, organizerId: string) {
  validateInventory(input);
  return Event.create({
    ...input,
    organizerId,
    availableCapacity: input.totalCapacity,
    ticketTypes: input.ticketTypes.map(ticket => ({ ...ticket, availableQuantity: ticket.totalQuantity }))
  });
}

export async function updateEvent(id: string, input: z.infer<typeof eventUpdateSchema>, userId: string) {
  const event = await Event.findById(id);
  if (!event) throw new AppError(404, "Event not found", "NOT_FOUND");
  if (event.organizerId.toString() !== userId) throw new AppError(403, "You cannot manage this event", "FORBIDDEN");
  const totalCapacity = input.totalCapacity ?? event.totalCapacity;
  if (input.ticketTypes) {
    validateInventory({ totalCapacity, ticketTypes: input.ticketTypes });
    const updatedTicketNames = new Set(input.ticketTypes.map(ticket => ticket.name));
    for (const ticket of event.ticketTypes) {
      const sold = ticket.totalQuantity - ticket.availableQuantity;
      if (sold > 0 && !updatedTicketNames.has(ticket.name)) {
        throw new AppError(400, "Cannot remove a ticket category with sold tickets", "INVALID_INVENTORY");
      }
    }
    const updatedTicketTypes = input.ticketTypes.map(ticket => {
      const existing = event.ticketTypes.find(item => item.name === ticket.name);
      const sold = existing ? existing.totalQuantity - existing.availableQuantity : 0;
      if (ticket.totalQuantity < sold) throw new AppError(400, "Cannot reduce below already sold quantity", "INVALID_INVENTORY");
      return { ...ticket, availableQuantity: ticket.totalQuantity - sold };
    });
    event.set("ticketTypes", updatedTicketTypes);
    event.totalCapacity = totalCapacity;
    event.availableCapacity = event.ticketTypes.reduce((sum, ticket) => sum + ticket.availableQuantity, 0);
  } else if (input.totalCapacity !== undefined && input.totalCapacity !== event.totalCapacity) {
    throw new AppError(400, "Update ticket quantities together with event capacity", "INVALID_INVENTORY");
  }
  if (input.title !== undefined) event.title = input.title;
  if (input.description !== undefined) event.description = input.description;
  if (input.venue !== undefined) event.venue = input.venue;
  if (input.eventDate !== undefined) event.eventDate = input.eventDate;
  if (input.status !== undefined) event.status = input.status;
  await event.save();
  return event;
}

export async function listEvents() {
  return Event.find({ status: "PUBLISHED", eventDate: { $gt: new Date() } }).sort({ eventDate: 1 });
}
