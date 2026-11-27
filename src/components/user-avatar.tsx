import Avatar from "boring-avatars"

export function UserAvatar({ githubId, size }: { githubId: number; size: number }) {
  return <Avatar name={String(githubId)} size={size} variant="marble" colors={["#2f2bad", "#ad2bad", "#e42692", "#f71568", "#f7db15"]} />
}
