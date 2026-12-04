'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FormMessage } from '@/components/forms/form-message';
import { TextField } from '@/components/forms/text-field';
import { Button } from '@/components/ui/button';

const visibilityHelp: Record<string, string> = {
  invite:
    'Invitation only — only people you invite can see or commit. The most private option.',
  invite_plus:
    'Invitation with guests — invitees can pass the invitation on to people they want to bring.',
  friends:
    'Friends — your friends can see this event and commit. Others need an invitation.',
  friends_plus:
    'Friends and their guests — friends can see and commit, and invitations can spread beyond them.',
  public:
    'Public — anyone signed in can find this event on the discovery page.',
  group:
    'Group — members of the sponsoring group can see and commit to this event.',
  group_plus:
    'Group with guests — members can see and commit, and invitations can spread beyond the group.',
  group_public:
    'Public group event — members commit freely, and anyone signed in can find it. Strangers follow the join policy you choose.',
};

const strangerPolicyHelp: Record<string, string> = {
  direct_rsvp: 'Anyone who can see this event may commit directly.',
  approval: 'Strangers must ask to join. You approve each request.',
  closed: 'Only people with an invitation can commit.',
};

export function CreateEventForm({
  groups,
}: {
  groups: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibilityLevel, setVisibilityLevel] = useState('friends');
  const [strangerJoinPolicy, setStrangerJoinPolicy] = useState('approval');
  const [venueType, setVenueType] = useState('public_venue');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const data = new FormData(event.currentTarget);
    const payload = {
      title: String(data.get('title') ?? ''),
      description: String(data.get('description') ?? ''),
      category: String(data.get('category') ?? 'socializing'),
      venueType: String(data.get('venueType') ?? 'in_person'),
      venueDescription: String(data.get('venueDescription') ?? ''),
      startAt: String(data.get('startAt') ?? ''),
      endAt: String(data.get('endAt') ?? '') || null,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      cutoffAt: String(data.get('cutoffAt') ?? '') || null,
      capacity: data.get('capacity') ? Number(data.get('capacity')) : null,
      acceptsLateJoiners: data.get('acceptsLateJoiners') === 'on',
      visibilityLevel: String(data.get('visibilityLevel') ?? 'friends'),
      strangerJoinPolicy:
        visibilityLevel === 'public' || visibilityLevel === 'group_public'
          ? String(data.get('strangerJoinPolicy') ?? 'approval')
          : null,
      sponsoringGroupId: visibilityLevel.startsWith('group')
        ? String(data.get('sponsoringGroupId') ?? '') || null
        : null,
      publishImmediately: true,
    };
    try {
      const response = await fetch('/api/events', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as {
        message?: string;
        event?: { id: string };
      };
      if (!response.ok || !body.event) {
        setError(body.message ?? 'The event could not be created.');
        setPending(false);
        return;
      }
      router.push(`/events/${body.event.id}`);
    } catch {
      setError('Something went wrong. Please check your connection.');
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <FormMessage error={error} success={null} />
      <TextField
        label="Event title"
        name="title"
        required
        maxLength={120}
        hint="A clear, specific name — people commit to what they understand."
      />
      <div className="space-y-1">
        <label htmlFor="description" className="block text-sm font-medium">
          Description
        </label>
        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={5000}
          className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="category" className="block text-sm font-medium">
            Category
          </label>
          <select
            id="category"
            name="category"
            className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="socializing">Socializing</option>
            <option value="food_drink">Food and drink</option>
            <option value="outdoors">Outdoors</option>
            <option value="games">Games</option>
            <option value="sports">Sports</option>
            <option value="arts">Arts</option>
            <option value="music">Music</option>
            <option value="learning">Learning</option>
            <option value="volunteering">Volunteering</option>
            <option value="wellness">Wellness</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="venueType" className="block text-sm font-medium">
            Venue
          </label>
          <select
            id="venueType"
            name="venueType"
            value={venueType}
            onChange={(event) => setVenueType(event.target.value)}
            className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="public_venue">A public venue</option>
            <option value="private_home">A private home</option>
            <option value="online">Online</option>
            <option value="other">Somewhere else</option>
          </select>
        </div>
      </div>
      <TextField
        label={venueType === 'online' ? 'How people join' : 'Where it happens'}
        name="venueDescription"
        maxLength={500}
        hint="Shared with attendees. Exact addresses stay optional by design."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Starts"
          name="startAt"
          type="datetime-local"
          required
        />
        <TextField
          label="Ends"
          name="endAt"
          type="datetime-local"
          hint="Optional."
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Commitment cutoff"
          name="cutoffAt"
          type="datetime-local"
          hint="Optional — defaults to 24 hours before start. Undecided responses expire then."
        />
        <TextField
          label="Capacity"
          name="capacity"
          type="number"
          min={1}
          max={10000}
          hint="Optional. Counts only firm Yeses — undecided never holds a spot."
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="visibilityLevel" className="block text-sm font-medium">
          Who can see this event
        </label>
        <select
          id="visibilityLevel"
          name="visibilityLevel"
          value={visibilityLevel}
          onChange={(event) => setVisibilityLevel(event.target.value)}
          className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="invite">Invitation only</option>
          <option value="invite_plus">Invitation with guests</option>
          <option value="friends">Friends</option>
          <option value="friends_plus">Friends and their guests</option>
          <option value="public">Public</option>
          <option value="group">Group</option>
          <option value="group_plus">Group with guests</option>
          <option value="group_public">Public group event</option>
        </select>
        <p className="text-sm text-slate-600">
          {visibilityHelp[visibilityLevel]}
        </p>
      </div>
      {visibilityLevel.startsWith('group') ? (
        <div className="space-y-1">
          <label
            htmlFor="sponsoringGroupId"
            className="block text-sm font-medium"
          >
            Sponsoring group
          </label>
          <select
            id="sponsoringGroupId"
            name="sponsoringGroupId"
            className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Choose a group…</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {visibilityLevel === 'public' || visibilityLevel === 'group_public' ? (
        <div className="space-y-1">
          <label
            htmlFor="strangerJoinPolicy"
            className="block text-sm font-medium"
          >
            How strangers join
          </label>
          <select
            id="strangerJoinPolicy"
            name="strangerJoinPolicy"
            value={strangerJoinPolicy}
            onChange={(event) => setStrangerJoinPolicy(event.target.value)}
            className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="direct_rsvp">Directly</option>
            <option value="approval">By approval</option>
            <option value="closed">Invitation only</option>
          </select>
          <p className="text-sm text-slate-600">
            {strangerPolicyHelp[strangerJoinPolicy]}
          </p>
        </div>
      ) : null}
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="acceptsLateJoiners"
          className="mt-1 h-4 w-4"
        />
        <span>
          Allow late joiners after the cutoff
          <span className="block text-slate-600">
            Off by default — for most events, a firm headcount is the point.
            Turn on for come-and-go gatherings.
          </span>
        </span>
      </label>
      <Button type="submit" disabled={pending} className="min-h-11">
        {pending ? 'Creating…' : 'Create event'}
      </Button>
    </form>
  );
}
