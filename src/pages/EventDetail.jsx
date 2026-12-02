import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Calendar, MapPin, Phone, Mail, ExternalLink, Navigation, Tag, Heart, Pencil, MessageCircle } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import CalendarExportButton from '@/components/CalendarExportButton';
import { formatEventDateRange } from '@/lib/eventDate';
import { safeHttpUrl } from '@/lib/safeUrl';
import EventSubmitDialog from '@/components/EventSubmitDialog';
import EventGallery from '@/components/events/EventGallery';
import { isOrganizerOnlyAccount, isPremiumUser, canCreateEvents, canMessageUsers } from '@/lib/plans';
import { messageContact } from '@/lib/contactChat';

export default function EventDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isFavorite, setIsFavorite] = useState(false);
  const [favId, setFavId] = useState(null);
  const [toggling, setToggling] = useState(false);
  const [user, setUser] = useState(null);
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    (async () => {
      try { setEvent(await base44.entities.Event.get(id)); }
      catch (e) { console.error(e); }
      finally { setLoading(false); }
    })();
  }, [id]);

  useEffect(() => {
    (async () => { try { if (await base44.auth.isAuthenticated()) setUser(await base44.auth.me()); } catch (e) { /* ignore */ } })();
  }, []);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const authed = await base44.auth.isAuthenticated();
        if (!authed) return;
        const favs = await base44.entities.EventFavorite.filter({ event_id: id });
        if (favs.length > 0) { setIsFavorite(true); setFavId(favs[0].id); }
      } catch (e) { /* ignore */ }
    })();
  }, [id]);

  const toggleFavorite = async () => {
    if (toggling) return;
    const wasFavorite = isFavorite;
    const previousFavId = favId;
    setToggling(true);
    // Optimistic: flip the heart immediately, roll back if the write fails.
    setIsFavorite(!wasFavorite);
    setFavId(wasFavorite ? null : `temp-${Date.now()}`);
    try {
      if (wasFavorite && previousFavId) {
        await base44.entities.EventFavorite.delete(previousFavId);
        toast.success('Removed from favourites');
      } else {
        const rec = await base44.entities.EventFavorite.create({ event_id: id, event_title: event?.title });
        setFavId(rec.id);
        toast.success('Event saved to favourites');
      }
      queryClient.invalidateQueries({ queryKey: ['event-favorites'] });
    } catch (e) {
      setIsFavorite(wasFavorite);
      setFavId(previousFavId);
      toast.error('Could not update favourite');
    } finally {
      setToggling(false);
    }
  };

  if (loading) return <div className="flex h-screen items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-primary" /></div>;
  if (!event) return <div className="flex h-screen flex-col items-center justify-center gap-4"><p className="text-muted-foreground">Event not found</p><button onClick={() => navigate(-1)} className="text-primary">Back</button></div>;

  const date = formatEventDateRange(event, 'full');

  return (
    <div className="min-h-screen bg-background pb-24">
      {event.photo_urls?.[0] ? (
        <div className="relative h-56 w-full">
          <img src={event.photo_urls[0]} alt={event.title} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-background to-transparent" />
          <div className="absolute left-4 z-10" style={{ top: 'calc(1rem + env(safe-area-inset-top))' }}>
            <button onClick={() => navigate(-1)} aria-label="Back" className="glove-target flex items-center justify-center rounded-full bg-card/95 backdrop-blur-lg">
              <ChevronLeft size={24} />
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4" style={{ paddingTop: 'calc(1rem + env(safe-area-inset-top))' }}>
          <button onClick={() => navigate(-1)} className="glove-target flex items-center gap-2 text-muted-foreground">
            <ChevronLeft size={24} /> Back
          </button>
        </div>
      )}

      <div className="p-4">
        <div className="mb-2 flex items-center gap-2">
          <Badge variant="secondary" className="capitalize">{event.category?.replace('_', ' ')}</Badge>
          {event.entry_fee_zar === 0 && <Badge className="bg-green-600">Free Entry</Badge>}
        </div>
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-bold">{event.title}</h1>
          {user && canCreateEvents(user) && (user.role === 'admin' || event.created_by_id === user.id) && <Button size="sm" variant="secondary" onClick={() => setEditOpen(true)}><Pencil size={14} className="mr-1" /> Edit</Button>}
        </div>
        <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><Calendar size={16} /> {date}</div>
        <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><MapPin size={16} /> {event.venue_name}</div>

        {event.description && <p className="mt-4 text-sm text-muted-foreground">{event.description}</p>}

        <div className="mt-4 space-y-2">
          {event.contact_phone && <div className="flex items-center gap-2 text-sm"><Phone size={16} className="text-primary" /> {event.contact_phone}</div>}
          {event.contact_email && <div className="flex items-center gap-2 text-sm"><Mail size={16} className="text-primary" /> {event.contact_email}</div>}
          {event.entry_fee_zar > 0 && <div className="flex items-center gap-2 text-sm"><Tag size={16} className="text-primary" /> R{event.entry_fee_zar} entry fee</div>}
        </div>

        <div className="mt-6 flex gap-2">
          <Button size="lg" variant={isFavorite ? 'default' : 'secondary'} className="min-h-[56px] px-5" onClick={toggleFavorite} disabled={toggling}>
            <Heart size={18} className="mr-2" fill={isFavorite ? 'currentColor' : 'none'} /> {isFavorite ? 'Favourited' : 'Save'}
          </Button>
          {!isOrganizerOnlyAccount(user) && (
            <Button size="lg" className="min-h-[56px] flex-1 text-base" onClick={() => navigate('/ride/active', { state: { destination: { lat: event.lat, lng: event.lng, name: event.venue_name } } })}>
              <Navigation size={18} className="mr-2" /> Navigate
            </Button>
          )}
          {safeHttpUrl(event.booking_link) && (
            <Button size="lg" variant="secondary" className="min-h-[56px] px-5" onClick={() => window.open(safeHttpUrl(event.booking_link), '_blank')}>
              <ExternalLink size={18} />
            </Button>
          )}
        </div>
        {canMessageUsers(user) && event.created_by_id && event.created_by_id !== user?.id && (
          <Button
            size="lg"
            variant="secondary"
            className="mt-2 min-h-[56px] w-full text-base"
            onClick={() => messageContact(navigate, event.created_by_id, 'Organizer')}>
            <MessageCircle size={18} className="mr-2" /> Message Organizer
          </Button>
        )}
        <div className="mt-2">
          <CalendarExportButton event={event} className="w-full" />
        </div>

        <EventGallery event={event} user={user} />

        <EventSubmitDialog open={editOpen} onOpenChange={setEditOpen} editEvent={event} onEditClose={() => setEditOpen(false)} onSubmitted={async () => { setEvent(await base44.entities.Event.get(id)); queryClient.invalidateQueries({ queryKey: ['events'] }); }} />
      </div>
    </div>
  );
}