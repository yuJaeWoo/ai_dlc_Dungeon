// 낭독기의 알림 자리 둘 (WP-14, WEB-NFR-24~26). 화면에는 보이지 않는다.
// 글이 같아도 다시 읽히도록, 알림마다 번호를 붙여 내용을 새로 넣는다.

export interface Announcement {
  id: number;
  text: string;
}

interface LiveRegionProps {
  /** 급하지 않은 것. 읽던 것을 마친 뒤에 전한다 */
  polite: Announcement | null;
  /** 급한 것. 곧바로 전한다 */
  assertive: Announcement | null;
}

export function LiveRegion({ polite, assertive }: LiveRegionProps) {
  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only-live">
        {polite === null ? null : <span key={polite.id}>{polite.text}</span>}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only-live">
        {assertive === null ? null : <span key={assertive.id}>{assertive.text}</span>}
      </div>
    </>
  );
}
