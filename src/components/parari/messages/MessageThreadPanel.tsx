"use client";

import * as React from "react";
import {isCustomerContext,type CustomerContext} from "@/lib/parari/messages/customerTypes";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {customerMessageCopy} from "@/lib/parari/messages/customerCopy";
import CustomerMessageSettings from "./CustomerMessageSettings";
import {NOTIFICATION_CHANGED} from "@/components/parari/notifications/NotificationBell";

import {
  supabase,
} from "@/lib/supabaseClient";


type ParariMessage = {
  id: string;
  body: string;
  created_at: string;
  is_mine: boolean;
};


type ConversationInfo = {
  thread_id:
    | string
    | null;

  counterpart: {
    user_id: string;

    username:
      | string
      | null;

    display_name:
      | string
      | null;
  };

  relationship_label:
    string;
  customer?:{tracked:boolean;canSend:boolean;blockedByMe:boolean};
};


type MessageThreadPanelProps = {
  threadId?: string | null;

  contextType?:
    | "application"
    | "calendar"
    | "membership"
    | "collaboration"
    | CustomerContext;
  readerId?:string|null;

  contextId?: string | null;

  fallbackCounterpartLabel?: string;

  onClose?: () => void;
};


function formatMessageDateTime(
  value: string,
) {
  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    return value;
  }

  return new Intl.DateTimeFormat(
    "ja-JP",
    {
      month:
        "numeric",

      day:
        "numeric",

      hour:
        "2-digit",

      minute:
        "2-digit",
    },
  ).format(date);
}


export default function MessageThreadPanel({
  threadId,
  contextType,
  contextId,
  readerId,
  fallbackCounterpartLabel =
    "連絡相手",
  onClose,
}: MessageThreadPanelProps) {
  const {locale}=usePreferredUiLocale("ja"),customerCopy=customerMessageCopy(locale);
  const {token,isCurrent}=useSubscriptionSession(true);
  const currentSession=React.useRef(isCurrent);currentSession.current=isCurrent;
  const requestRef=React.useRef<{text:string;id:string}|null>(null);
  const [displayToken,setDisplayToken]=React.useState<string|null>(null);

  const [
    conversation,
    setConversation,
  ] =
    React.useState<
      ConversationInfo | null
    >(null);

  const [
    messages,
    setMessages,
  ] =
    React.useState<
      ParariMessage[]
    >([]);

  const [
    draft,
    setDraft,
  ] =
    React.useState("");

  const [
    loading,
    setLoading,
  ] =
    React.useState(true);

  const [
    sending,
    setSending,
  ] =
    React.useState(false);

  const [
    statusMessage,
    setStatusMessage,
  ] =
    React.useState("");


  const loadMessages =
    React.useCallback(
      async () => {
        setLoading(true);
        setStatusMessage("");

        try {
          if (!supabase) {
            setStatusMessage(
              "ログイン情報を確認できませんでした。",
            );
            return;
          }

          const {
            data: { session },
          } =
            await supabase.auth.getSession();

          if (
            !session?.access_token||!currentSession.current(session.access_token)
          ) {
            setStatusMessage(
              "ログイン情報を確認できませんでした。",
            );
            return;
          }

          const params =
            new URLSearchParams();

          if (threadId) {
            params.set(
              "threadId",
              threadId,
            );
          } else if (
            contextType &&
            contextId
          ) {
            params.set(
              "contextType",
              contextType,
            );

            params.set(
              "contextId",
              contextId,
            );
            if(readerId&&isCustomerContext(contextType))params.set("readerId",readerId);
          } else {
            setStatusMessage(
              "メッセージを開けませんでした。",
            );
            return;
          }

          const response =
            await fetch(
              `/api/messages?${params.toString()}`,
              {
                method:
                  "GET",

                headers: {
                  Authorization:
                    `Bearer ${session.access_token}`,
                },

                cache:
                  "no-store",
              },
            );

          const result =
            (await response
              .json()
              .catch(
                () => null,
              )) as
              | {
                  ok?: boolean;

                  conversation?:
                    ConversationInfo;

                  messages?:
                    ParariMessage[];

                  message?: string;
                }
              | null;

          if(!currentSession.current(session.access_token))return;
          setDisplayToken(session.access_token);
          if (
            !response.ok ||
            !result?.ok
          ) {
            setConversation(
              null,
            );

            setMessages([]);

            setStatusMessage(
              result?.message ??
                "メッセージを取得できませんでした。",
            );

            return;
          }

          setConversation(
            result.conversation ??
              null,
          );

          const loaded=result.messages??[];
          setMessages(loaded);
          const loadedThread=result.conversation?.thread_id;
          const received=loaded.filter(m=>!m.is_mine).map(m=>m.id);
          if(loadedThread&&received.length){
            // Do not mark messages that arrived after this fetch as read.
            for(let i=0;i<received.length;i+=1000){
              try{
                const mark=await fetch("/api/notifications",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({action:"readMessages",threadId:loadedThread,messageIds:received.slice(i,i+1000)})});
                if(mark.ok)window.dispatchEvent(new Event(NOTIFICATION_CHANGED));
              }catch{/* Existing conversation remains usable if notifications are unavailable. */}
            }
          }
        } catch (error) {
          console.error(
            "[MESSAGE panel] load failed:",
            error,
          );

          if(token&&currentSession.current(token)){setDisplayToken(token);setStatusMessage("メッセージを取得できませんでした。");}
        } finally {
          setLoading(false);
        }
      },
      [
        threadId,
        contextType,
        contextId,
        readerId,token,
      ],
    );


  React.useEffect(()=>{setConversation(null);setMessages([]);setDraft("");setDisplayToken(null);requestRef.current=null;},[token,threadId,contextId,readerId]);
  React.useEffect(() => {
    if(token)void loadMessages();
  }, [
    loadMessages,
  ]);


  async function sendMessage() {
    const normalizedDraft =
      draft.trim();

    if (
      !normalizedDraft ||
      sending
    ) {
      return;
    }

    setSending(true);
    setStatusMessage("");

    try {
      if (!supabase) {
        setStatusMessage(
          "ログイン情報を確認できませんでした。",
        );
        return;
      }

      const {
        data: { session },
      } =
        await supabase.auth.getSession();

      if (
        !session?.access_token||!currentSession.current(session.access_token)
      ) {
        setStatusMessage(
          "ログイン情報を確認できませんでした。",
        );
        return;
      }

      const payload:
        Record<
          string,
          string
        > = {
          message:
            normalizedDraft,
        };
      if(!requestRef.current||requestRef.current.text!==normalizedDraft)requestRef.current={text:normalizedDraft,id:crypto.randomUUID()};
      payload.requestId=requestRef.current.id;
      if(conversation?.counterpart.user_id)payload.expectedCounterpart=conversation.counterpart.user_id;

      if (threadId) {
        payload.threadId =
          threadId;
      } else if (
        contextType &&
        contextId
      ) {
        payload.contextType =
          contextType;

        payload.contextId =
          contextId;
        if(readerId&&isCustomerContext(contextType))payload.readerId=readerId;
      } else {
        setStatusMessage(
          "メッセージを送信できませんでした。",
        );
        return;
      }

      const response =
        await fetch(
          "/api/messages",
          {
            method:
              "POST",

            headers: {
              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${session.access_token}`,
            },

            body:
              JSON.stringify(
                payload,
              ),
          },
        );

      const result =
        (await response
          .json()
          .catch(
            () => null,
          )) as
          | {
              ok?: boolean;

              conversation?: {
                thread_id:
                  string;
              };

              createdMessage?:
                ParariMessage;

              message?: string;
            }
          | null;

      if(!currentSession.current(session.access_token))return;
      if (
        !response.ok ||
        !result?.ok ||
        !result.createdMessage
      ) {
        setStatusMessage(
          result?.message ??
            "メッセージを送信できませんでした。",
        );

        return;
      }

      setMessages(
        (current) => [
          ...current,
          result.createdMessage as
            ParariMessage,
        ],
      );

      if (
        conversation &&
        !conversation.thread_id &&
        result.conversation
          ?.thread_id
      ) {
        setConversation({
          ...conversation,

          thread_id:
            result.conversation
              .thread_id,
        });
      }

      requestRef.current=null;
      setDraft("");
      if(isCustomerContext(contextType)||conversation?.customer)void loadMessages();
    } catch (error) {
      console.error(
        "[MESSAGE panel] send failed:",
        error,
      );

      setStatusMessage(
        "メッセージを送信できませんでした。",
      );
    } finally {
      setSending(false);
    }
  }


  if(token===undefined||displayToken!==token&&!!token)return <p role="status" className="mt-4 text-sm text-neutral-500">…</p>;
  if(!token)return <p className="mt-4 text-sm text-neutral-500">ログインしてください。</p>;
  const customerTracked=isCustomerContext(contextType)||conversation?.customer?.tracked===true;
  const customerUnavailable=customerTracked&&conversation?.customer?.canSend!==true;
  const counterpartName =
    conversation
      ?.counterpart
      .display_name ||
    conversation
      ?.counterpart
      .username ||
    fallbackCounterpartLabel;


  return (
    <div className="mt-4 rounded-2xl border border-neutral-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-bold text-neutral-950">
            {counterpartName}
          </div>

          <p className="mt-1 text-xs text-neutral-500">
            {conversation
              ?.relationship_label ||
              "メッセージ"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void loadMessages();
            }}
            disabled={loading}
            className="rounded-full bg-neutral-100 px-3 py-1.5 text-xs font-bold text-neutral-600 transition hover:bg-neutral-200 disabled:opacity-40"
          >
            更新
          </button>

          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-neutral-100 px-3 py-1.5 text-xs font-bold text-neutral-600 transition hover:bg-neutral-200"
            >
              閉じる
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-4 max-h-80 space-y-3 overflow-y-auto rounded-xl bg-neutral-50 p-3">
        {loading ? (
          <p className="text-sm text-neutral-500">
            メッセージを読み込んでいます...
          </p>
        ) : messages.length ===
          0 ? (
          <p className="text-sm text-neutral-500">
            まだメッセージはありません。
          </p>
        ) : (
          messages.map(
            (message) => (
              <div
                key={message.id}
                className={
                  message.is_mine
                    ? "ml-auto max-w-[85%] rounded-2xl bg-neutral-900 px-4 py-3 text-white"
                    : "mr-auto max-w-[85%] rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-neutral-900"
                }
              >
                <div className="whitespace-pre-wrap text-sm leading-6">
                  {message.body}
                </div>

                <div
                  className={
                    message.is_mine
                      ? "mt-1 text-[10px] text-neutral-300"
                      : "mt-1 text-[10px] text-neutral-400"
                  }
                >
                  {formatMessageDateTime(
                    message.created_at,
                  )}
                </div>
              </div>
            ),
          )
        )}
      </div>

      {customerTracked&&<p className="mt-3 text-xs text-neutral-600">{customerUnavailable?customerCopy.unavailable:customerCopy.help}</p>}
      {conversation?.thread_id&&conversation?.customer?.tracked&&<CustomerMessageSettings threadId={conversation.thread_id} onChanged={()=>void loadMessages()}/>}
      <div className="mt-4">
        <textarea
          disabled={customerUnavailable||loading}
          value={draft}
          onChange={(event) => {
            setDraft(
              event.target.value,
            );
          }}
          maxLength={2000}
          rows={3}
          placeholder="メッセージを入力"
          className="w-full resize-y rounded-xl border border-neutral-300 bg-white px-3 py-3 text-sm leading-6 outline-none focus:border-neutral-600"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-neutral-400">
            {draft.length}
            /2000
          </div>

          <button
            type="button"
            disabled={
              sending ||loading||customerUnavailable||
              !draft.trim()
            }
            onClick={() => {
              void sendMessage();
            }}
            className="rounded-full bg-neutral-950 px-5 py-2 text-xs font-bold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sending
              ? "送信中..."
              : "送信"}
          </button>
        </div>

        {statusMessage ? (
          <p className="mt-2 text-xs leading-6 text-red-600">
            {statusMessage}
          </p>
        ) : null}
      </div>
    </div>
  );
}
