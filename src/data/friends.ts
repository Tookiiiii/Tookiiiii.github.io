import rawFriends from '@/data/friends.json';

export interface Friend {
  id: string;
  name: string;
  url: string;
  description: string;
  avatar: string;
  tag: string;
}

export const friendsData: Friend[] = rawFriends;
