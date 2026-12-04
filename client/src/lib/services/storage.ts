interface StorageData {
  followUserId: string | null;
  roomId: string | null;
  userId: string | null;
}

export class Storage {
  private data: StorageData;

  constructor() {
    this.data = {
      roomId: null,
      userId: null,
      followUserId: null,
    };
  }

  setRoomId(roomId: string | null): void {
    this.data.roomId = roomId;
  }

  getUserId(): string | null {
    return this.data.userId;
  }

  setUserId(userId: string | null): void {
    this.data.userId = userId;
  }

  getFollowUserId(): string | null {
    return this.data.followUserId;
  }

  setFollowUserId(followUserId: string | null): void {
    this.data.followUserId = followUserId;
  }

  getAll(): StorageData {
    return { ...this.data };
  }

  clear(): void {
    this.data = {
      roomId: null,
      userId: null,
      followUserId: null,
    };
  }
}

export const storage = new Storage();
